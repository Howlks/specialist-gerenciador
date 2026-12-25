// Which tools of a connector stay on (per-tool-profile.md). The profile's `tools` says it; Claude Code gets the other
// tools in `permissions.deny` of the user's settings.json, OpenCode in `permission`, and Codex, Antigravity, Gemini CLI
// and VS Code get the list of the ones that stay, inside the connector. The way back
// lives in ~/.specialist-agent/tool-filters.json: the cut that undoes the change byte for byte and, for a file someone
// changed in the meantime, what was added. The person's own rules never go into it and never change.
// The specialist-context library does the rest of a profile and writes none of these three things.
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import {
  AI_NAME,
  FileError,
  claudePaths,
  codexPaths,
  createTableAdapter,
  estimateTokens,
  fullMcpCost,
  language,
  mcpNamesCost,
  measurementKey,
  readConfigJson,
  readConfigJsonc,
  readJson,
  readText,
  readTextStrict,
  remove,
  toolCost,
  writeConfig,
  writeJson,
  type Adapter,
  type Ai,
  type ContextItem,
  type Environment,
  type McpConfig,
  type McpTool,
  type Measurements,
  type StoredItem,
  type TableAi,
} from 'specialist-context'
import { canFilterTools } from '../ais.ts'
import { textsIn } from '../lang.ts'
import {
  NEW_SETTINGS,
  TOOL_LISTS,
  addDeny,
  addPermissions,
  applyEdit,
  codexToolLists,
  denyRule,
  denyRules,
  isAmbiguousConnector,
  isListAi,
  openCodeDenies,
  openCodeTool,
  removeDeny,
  removePermissions,
  restoreEnabledTools,
  restoreToolList,
  setEnabledTools,
  setToolList,
  settingsShape,
  toolLists,
  undoEdit,
  type EnabledToolsEdit,
  type ListAi,
  type TextEdit,
} from './tool-filter-text.ts'

/** The note of what the profile's filters added, inside the controller's home folder. */
export const TOOL_FILTERS_FILE = 'tool-filters.json'

/** Why a connector the profile names in `tools` stays whole. */
export type WholeReason = 'pinned' | 'not-manageable' | 'not-measured' | 'off' | 'no-known-tools' | 'no-filter-in-ai' | 'multiline-value' | 'ambiguous-name' | 'no-filter-in-file' | 'own-permissions'

export interface FilteredConnector {
  id: string
  connector: string
  enabled: string[]
  /** The tools that leave, with what each one weighs in every conversation. */
  disabled: { name: string; tokens: number }[]
  total: number
}

export interface WholeConnector {
  connector: string
  reason: WholeReason
  tokens: number
  estimated?: boolean
}

export interface ToolFilterChange {
  filtered: FilteredConnector[]
  /** Names in the profile's list that the measurement does not have. */
  unknown: { connector: string; tools: string[] }[]
  whole: WholeConnector[]
  /** Connectors that get back the tools a profile had turned off. */
  released: string[]
  /** The configuration file that changes, or null. */
  file: string | null
}

/** A connector of the inventory, with what its tools say (measured ones only). */
export interface ConnectorItem extends ContextItem {
  /** The tools that are on. */
  enabledTools?: string[]
  /** What each tool weighs in every conversation, on or off. */
  costPerTool?: Record<string, number>
  /** Only the names load (the tool search of Claude Code). */
  namesOnly?: boolean
}

/** What the profile editor shows of a connector (manager/profiles-screen.md R13). */
export interface MeasuredTools {
  /** Only the names load, so that is all each tool weighs. */
  namesOnly: boolean
  tools: { name: string; tokens: number; on: boolean }[]
}

interface Entry {
  id: string
  connector: string
  enabled: string[]
  total: number
  /** Claude Code and OpenCode: the rules the profile added. */
  rules?: string[]
  /** The other AIs: the line or value written and the one it replaced (null: there was none). */
  line?: string
  previous?: string | null
}

interface Filter {
  file: string
  at: string
  /** In the order they were made; undone from the last to the first. */
  edits: TextEdit[]
  /** Fingerprints of the file before and after. */
  before: string
  after: string
  created: { file: boolean; permissions: boolean; deny: boolean }
  connectors: Entry[]
}

interface Notes {
  version: 1
  filters: Partial<Record<Ai, Filter>>
}

export interface Wanted {
  item: ContextItem
  enabled: string[]
  disabled: string[]
  total: number
}

const sha = (text: string | null) => createHash('sha256').update(text === null ? '\u0000missing' : text).digest('hex')
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The tools the profile keeps of this connector, by its id or name without case; null: the profile does not name it. */
export function toolsFor(tools: Record<string, string[]> | undefined, item: { id: string; name: string }): string[] | null {
  const key = Object.keys(tools ?? {}).find((k) => [item.id.toLowerCase(), item.name.toLowerCase()].includes(k.trim().toLowerCase()))
  return key === undefined ? null : tools![key]!
}

interface Measured {
  tools: McpTool[]
  /** With tool search in Claude Code, only the names load. */
  namesOnly: boolean
  /** The whole connector, with every tool on. */
  whole: number
}

const toolTokens = (connector: string, m: Measured, tool: McpTool) => (m.namesOnly ? mcpNamesCost(connector, [tool]) : toolCost(tool))
const costWithout = (connector: string, m: Measured, off: ReadonlySet<string>) => m.whole - m.tools.filter((x) => off.has(x.name)).reduce((n, x) => n + toolTokens(connector, m, x), 0)

/** Whether the item was counted by its names only: a weighed item says it, and in another the two costs differ. */
const countedByName = (i: ConnectorItem): boolean => i.namesOnly ?? (i.cost ?? i.tokens) !== i.fullTokens

function measured(i: ConnectorItem, m: Measurements[string] | undefined): Measured | null {
  if (!m) return null
  const namesOnly = countedByName(i)
  return { tools: m.tools, namesOnly, whole: (namesOnly ? mcpNamesCost(i.name, m.tools) : fullMcpCost(m.tools)) + estimateTokens(m.instructions) }
}

/** The configuration of a stored connector, which is as its AI writes it, in the names the measurements use. */
function storedConfig(file: string): McpConfig | null {
  const c = readJson<Record<string, unknown> | null>(file, null)
  if (!c) return null
  const url = [c.httpUrl, c.serverUrl, c.url].find((x) => typeof x === 'string')
  // OpenCode: one list with the command and its arguments, and `environment`.
  const [command, ...args] = Array.isArray(c.command) ? c.command.map(String) : []
  return { ...c, ...(url === undefined ? {} : { url }), ...(command === undefined ? {} : { command, args }), ...(isObj(c.environment) ? { env: c.environment } : {}) } as McpConfig
}

/** The configuration of a connector of the inventory, as the adapter reads it (never a plugin's). */
function configsOf(base: Adapter) {
  const all = base.allServers?.() ?? base.servers()
  return (i: ContextItem) => all.find((s) => !s.plugin && s.name === i.name && s.scope === i.scope && (!s.file || s.file === i.path))
}

/** The text with the connector's own list where the profile's is, only while it is still the profile's. */
const withOwnList = (ai: Ai, text: string, c: Entry): string =>
  c.line === undefined ? text : isListAi(ai) ? restoreToolList(text, c.connector, TOOL_LISTS[ai].allow, c.line, c.previous ?? null) : restoreEnabledTools(text, c.connector, c.line, c.previous ?? null)

/** The text without what the profile added. */
function withoutFilter(ai: Ai, text: string, f: Filter): string {
  if (sha(text) === f.after) {
    let out: string | null = text
    for (const e of [...f.edits].reverse()) out = out === null ? null : undoEdit(out, e)
    if (out !== null) return out
  }
  // The note was written and the file was not (the program stopped in between): there is nothing to undo.
  if (sha(text) === f.before) return text
  // Someone changed the file after the profile: only what the profile added leaves, and only while it is still there.
  const out = f.connectors.reduce((s, c) => withOwnList(ai, s, c), text)
  const rules = f.connectors.flatMap((c) => c.rules ?? [])
  if (!rules.length) return out
  return ai === 'opencode' ? removePermissions(out, rules, f.created.permissions) : removeDeny(out, rules, f.created)
}

/** The edit that leaves only those tools on in the connector's own entry. */
const listEdit = (ai: Ai, text: string, connector: string, enabled: readonly string[]): EnabledToolsEdit =>
  isListAi(ai) ? setToolList(text || '{}', connector, TOOL_LISTS[ai].allow, enabled) : setEnabledTools(text, connector, enabled)

export function createToolFilters({ root, environment: env, now = () => new Date() }: { root: string; environment: Environment; now?: () => Date }) {
  const stateFile = join(root, TOOL_FILTERS_FILE)
  /** The file that gets the filter; null: the AI has none. */
  const fileOf = (ai: Ai): string | null => {
    if (!canFilterTools(ai)) return null
    if (ai === 'claude') return claudePaths(env).settings
    if (ai === 'codex') return codexPaths(env).config
    const inFolder = (name: string) => join(createTableAdapter(ai as TableAi, env).folder, name)
    if (ai === 'antigravity') return inFolder('mcp_config.json')
    if (ai === 'gemini-cli') return inFolder('settings.json')
    if (ai === 'vscode') return inFolder('mcp-config.json')
    // OpenCode reads both and the .jsonc one last.
    if (ai === 'opencode') return ['opencode.jsonc', 'opencode.json'].map(inFolder).find((f) => readText(f) !== null) ?? inFolder('opencode.json')
    return null
  }
  /** The file as an object; for reading, one with an error counts as empty. */
  const parsed = (ai: Ai, text: string | null): Record<string, unknown> => {
    try {
      return readConfigJsonc(fileOf(ai)!, text)
    } catch {
      return {}
    }
  }
  const tx = (pt: string, en: string) => textsIn(language())(pt, en)

  /** The note on disk. One this version cannot read stops the change: it is the only way back. */
  function notes(): Notes {
    const raw = readConfigJson(stateFile)
    if (!Object.keys(raw).length) return { version: 1, filters: {} }
    if (raw.version !== 1 || !isObj(raw.filters)) throw new FileError(tx(`${stateFile} é de outra versão do Specialist Agent. Não mudei nada.`, `${stateFile} belongs to another version of Specialist Agent. Nothing changed.`))
    return raw as unknown as Notes
  }

  function note(ai: Ai, f: Filter | null): void {
    const all = notes()
    if (f) all.filters[ai] = f
    else delete all.filters[ai]
    if (Object.keys(all.filters).length) writeJson(stateFile, all)
    else remove(stateFile)
  }

  const current = (ai: Ai): Filter | null => notes().filters[ai] ?? null

  /** The AI's file without what a profile added; for reading, a file with an error counts as it is. */
  function textWithout(ai: Ai): string | null {
    const file = fileOf(ai)
    const text = file ? readText(file) : null
    const f = current(ai)
    if (!f || text === null) return text
    try {
      return withoutFilter(ai, text, f)
    } catch {
      return text
    }
  }

  /** The tools of a connector that are off by the AI's own files, also the ones written by hand. `user`: the text of the user's file. */
  function offByFiles(ai: Ai, item: Pick<ContextItem, 'name' | 'scope'>, tools: readonly McpTool[], config: McpConfig, user: string | null): Set<string> {
    const names = (off: (name: string) => boolean | undefined) => new Set(tools.map((x) => x.name).filter(off))
    if (ai === 'claude') {
      const project = env.project ? ['settings.json', 'settings.local.json'].map((n) => readText(join(env.project!, '.claude', n))) : []
      const rules = new Set([user, ...project].flatMap(denyRules))
      return names((x) => rules.has(denyRule(item.name, x)))
    }
    if (ai === 'codex') {
      const lists = (item.scope === 'user' ? codexToolLists(user, item.name) : null) ?? toolLists(config)
      return names((x) => (lists.enabled && !lists.enabled.includes(x)) || lists.disabled?.includes(x))
    }
    if (isListAi(ai)) {
      const { allow, deny } = TOOL_LISTS[ai]
      const servers = parsed(ai, user).mcpServers
      const own = item.scope === 'user' && isObj(servers) ? servers[item.name] : undefined
      const c = (isObj(own) ? own : config) as Record<string, unknown>
      const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null)
      const enabled = list(c[allow])
      const disabled = deny ? list(c[deny]) : null
      // Copilot: `*` is every tool. Gemini CLI: `name(...)` allows the tool with those arguments.
      const has = (l: readonly string[], x: string) => l.includes(x) || (ai === 'vscode' && l.includes('*')) || (ai === 'gemini-cli' && l.some((e) => e.startsWith(`${x}(`)))
      return names((x) => (enabled && !has(enabled, x)) || disabled?.includes(x))
    }
    if (ai === 'opencode') {
      const denied = openCodeDenies(parsed(ai, user))
      return names((x) => denied(openCodeTool(item.name, x)))
    }
    return new Set()
  }

  /** The inventory with each measured connector weighing only the tools that are on. Reads only. */
  function weigh(ai: Ai, base: Adapter, items: ContextItem[], measurements: Measurements): ContextItem[] {
    if (!items.some((i) => i.kind === 'mcp' && i.tools)) return items
    const find = configsOf(base)
    const file = fileOf(ai)
    const user = file ? readText(file) : null
    return items.map((i): ContextItem => {
      const server = i.kind === 'mcp' && i.tools ? find(i) : undefined
      const m = server ? measured(i, measurements[measurementKey(server.config, server.launch)]) : null
      if (!server || !m) return i
      const off = offByFiles(ai, i, m.tools, server.config, user)
      const cost = costWithout(i.name, m, off)
      const item: ConnectorItem = {
        ...i,
        tokens: i.enabled ? cost : i.tokens,
        cost,
        enabledTools: m.tools.map((x) => x.name).filter((x) => !off.has(x)),
        costPerTool: Object.fromEntries(m.tools.map((x) => [x.name, toolTokens(i.name, m, x)])),
        namesOnly: m.namesOnly,
      }
      return item
    })
  }

  /**
   * What each connector weighs once the present filter is gone, and with the tools a profile keeps: applying a profile
   * takes the last filter out first. Reads only.
   */
  function reader(ai: Ai, base: Adapter, measurements: Measurements, stored: readonly StoredItem[]) {
    const find = configsOf(base)
    const user = textWithout(ai)
    const read = (i: ContextItem) => {
      const server = find(i)
      const copy = server ? null : (stored.find((x) => x.id === i.id && x.lever.mode === 'json')?.storedPath ?? null)
      const config = server?.config ?? (copy ? storedConfig(copy) : null)
      const m = config ? measured(i, measurements[measurementKey(config, server?.launch)]) : null
      return m && config ? { m, off: offByFiles(ai, i, m.tools, config, user) } : null
    }
    /** The tokens of the connector with the profile's `keep`, or with only what the person's files say. */
    const after = (i: ContextItem, keep?: readonly string[]): number => {
      const r = read(i)
      if (!r) return i.cost ?? i.tokens
      if (!keep) return costWithout(i.name, r.m, r.off)
      // Codex: the profile's list takes the place of the person's `enabled_tools`; `disabled_tools` goes on.
      const own = ai === 'codex' ? new Set(codexToolLists(user, i.name)?.disabled ?? []) : isListAi(ai) ? refused(ai, i) : r.off
      return costWithout(i.name, r.m, new Set([...own, ...r.m.tools.map((x) => x.name).filter((x) => !keep.includes(x))]))
    }
    /** Every measured tool of a connector, stored or not, with what it weighs; on: the person's own files do not turn it off. */
    const tools = (i: ContextItem): MeasuredTools | null => {
      const r = read(i)
      return r && { namesOnly: r.m.namesOnly, tools: r.m.tools.map((x) => ({ name: x.name, tokens: toolTokens(i.name, r.m, x), on: !r.off.has(x.name) })) }
    }
    /** What the person's own list of refused tools has: it goes on over the profile's list. */
    const refused = (list: ListAi, i: ContextItem): Set<string> => {
      const servers = parsed(ai, user).mcpServers
      const c = isObj(servers) ? servers[i.name] : null
      const { deny } = TOOL_LISTS[list]
      const names = deny && isObj(c) ? c[deny] : null
      return new Set(Array.isArray(names) ? names.filter((x): x is string => typeof x === 'string') : [])
    }
    /** The file a connector is in, or goes back to from the library. */
    const place = (i: ContextItem): string | undefined => {
      const lever = i.inLibrary ? stored.find((x) => x.id === i.id)?.lever : undefined
      return lever?.mode === 'json' ? lever.file : i.path
    }
    return { user, read, after, tools, place }
  }
  type Reader = ReturnType<typeof reader>

  /** What the profile's `tools` does to the connectors, given which ones end up on. Reads only. */
  function plan({ ai, tools, items, isOn, isPinned, from }: { ai: Ai; tools: Record<string, string[]> | undefined; items: readonly ContextItem[]; isOn: (i: ContextItem) => boolean; isPinned: (i: ContextItem) => boolean; from: Reader }): { change: ToolFilterChange; wanted: Wanted[] } {
    const change: ToolFilterChange = { filtered: [], unknown: [], whole: [], released: [], file: null }
    const wanted: Wanted[] = []
    const connectors = items.filter((i) => i.kind === 'mcp')
    for (const i of connectors) {
      const list = toolsFor(tools, i)
      if (!list) continue
      const r = from.read(i)
      const known = r?.m.tools.map((x) => x.name) ?? []
      const enabled = known.filter((x) => list.includes(x))
      const off = r?.m.tools.filter((x) => !list.includes(x.name)) ?? []
      const rules = new Set(off.map((x) => denyRule(i.name, x.name)))
      const ambiguous = () => isAmbiguousConnector(i.name) || connectors.some((x) => x.name !== i.name && denyRule(x.name, '') === denyRule(i.name, '')) || enabled.some((x) => rules.has(denyRule(i.name, x)))
      const inConnector = (): WholeReason | null => {
        if (isListAi(ai) && from.place(i) !== fileOf(ai)) return 'no-filter-in-file'
        // Its entry comes back from the library before the filter is written.
        if (isListAi(ai) && i.inLibrary) return null
        const e = listEdit(ai, from.user ?? '', i.name, enabled)
        return 'reason' in e ? (e.reason === 'no-table' ? 'not-manageable' : e.reason) : null
      }
      const inPermission = (): WholeReason | null => {
        const near = (a: string, b: string) => openCodeTool(a, '').startsWith(openCodeTool(b, ''))
        if (connectors.some((x) => x.name !== i.name && (near(x.name, i.name) || near(i.name, x.name)))) return 'ambiguous-name'
        if (off.some((x) => enabled.some((y) => openCodeTool(i.name, x.name) === openCodeTool(i.name, y)))) return 'ambiguous-name'
        const config = parsed(ai, from.user)
        const own = isObj(config.permission) ? config.permission : {}
        const kept = r?.off ?? new Set<string>()
        return off.some((x) => !kept.has(x.name) && Object.hasOwn(own, openCodeTool(i.name, x.name))) ? 'own-permissions' : null
      }
      const reason: WholeReason | null = !i.manageable
        ? 'not-manageable'
        : !isOn(i)
          ? 'off'
          : isPinned(i)
            ? 'pinned'
            : !fileOf(ai)
              ? 'no-filter-in-ai'
              : !r
                ? 'not-measured'
                : !enabled.length
                  ? 'no-known-tools'
                  : ai === 'claude'
                    ? ambiguous()
                      ? 'ambiguous-name'
                      : null
                    : ai === 'opencode'
                      ? inPermission()
                      : inConnector()
      const unknown = r ? [...new Set(list)].filter((x) => !known.includes(x)) : []
      if (unknown.length) change.unknown.push({ connector: i.name, tools: unknown })
      if (reason || !r) {
        change.whole.push({ connector: i.name, reason: reason ?? 'not-measured', tokens: from.after(i), ...(r ? {} : { estimated: true }) })
        continue
      }
      wanted.push({ item: i, enabled, disabled: off.map((x) => x.name), total: known.length })
      change.filtered.push({ id: i.id, connector: i.name, enabled, disabled: off.map((x) => ({ name: x.name, tokens: toolTokens(i.name, r.m, x) })), total: known.length })
    }
    const before = current(ai)?.connectors.map((c) => c.connector) ?? []
    change.released = before.filter((n) => !wanted.some((w) => w.item.name === n))
    if (wanted.length || before.length) change.file = fileOf(ai)
    return { change, wanted }
  }

  /**
   * Takes the profile's filter out of the AI's file. Returns how to put it back (for a change that fails afterwards), or
   * null when there was none. A file that cannot be read stops here, with the filter and its note as they were.
   */
  function release(ai: Ai): (() => void) | null {
    const f = current(ai)
    if (!f) return null
    const text = readTextStrict(f.file)
    let left = text
    if (text !== null) {
      if (ai === 'claude') readConfigJson(f.file, text)
      else if (ai !== 'codex') readConfigJsonc(f.file, text)
      left = withoutFilter(ai, text, f)
      if (f.created.file && left === NEW_SETTINGS) {
        remove(f.file)
        left = null
      } else if (left !== text) writeConfig(f.file, left, new Set(), { expected: text })
    }
    note(ai, null)
    return () => {
      if (text === null || readTextStrict(f.file) !== left) return
      note(ai, f)
      if (left !== text) writeConfig(f.file, text, new Set([f.file]), { expected: left })
    }
  }

  /**
   * Connectors the person is about to store by hand. Where the list is inside the entry that leaves the file
   * (`isListAi`; Codex only turns its entry off in place), the profile's list would go to the library with it and the
   * person's would be lost, so they leave with the tools they had before the profile; the others keep the filter. Returns how to put it back
   * (for a change that fails afterwards), or null when nothing changed.
   */
  function releaseStored(ai: Ai, items: readonly ContextItem[]): (() => void) | null {
    const f = isListAi(ai) ? current(ai) : null
    if (!f) return null
    const goes = (c: Entry) => items.some((i) => i.kind === 'mcp' && i.name === c.connector && i.path === f.file)
    const text = f.connectors.some(goes) ? readTextStrict(f.file) : null
    if (text === null) return null
    readConfigJsonc(f.file, text)
    const left = f.connectors.filter(goes).reduce((s, c) => withOwnList(ai, s, c), text)
    const connectors = f.connectors.filter((c) => !goes(c))
    if (left !== text) writeConfig(f.file, left, new Set(), { expected: text })
    // The cuts no longer fit the file: the connectors that stay leave the filter by their own list.
    note(ai, connectors.length ? { ...f, edits: [], before: '', after: '', connectors } : null)
    return () => {
      if (readTextStrict(f.file) !== left) return
      note(ai, f)
      if (left !== text) writeConfig(f.file, text, new Set([f.file]), { expected: left })
    }
  }

  /**
   * Writes the planned filter in the file as it is now. The note goes first, and leaves if the file cannot be written.
   * `backups`: the files that already have their .sa-bak copy in this change.
   */
  function write(ai: Ai, wanted: readonly Wanted[], backups: Set<string>): void {
    const file = fileOf(ai)
    if (!file || !wanted.length) return
    const text = readTextStrict(file)
    const edits: TextEdit[] = []
    const connectors: Entry[] = []
    const created = { file: false, permissions: false, deny: false }
    let out = text
    const entry = (w: Wanted) => ({ id: w.item.id, connector: w.item.name, enabled: w.enabled, total: w.total })
    if (ai === 'claude') {
      const data = readConfigJson(file, text)
      if (text !== null && settingsShape(text) !== 'ok') throw new FileError(tx(`"permissions" de ${file} não está no formato do ${AI_NAME.claude}. Não mudei nada nele.`, `"permissions" of ${file} is not in the format of ${AI_NAME.claude}. Nothing changed in it.`))
      const has = new Set(denyRules(text))
      for (const w of wanted) {
        const rules = [...new Set(w.disabled.map((x) => denyRule(w.item.name, x)))].filter((r) => !has.has(r))
        for (const r of rules) has.add(r)
        connectors.push({ ...entry(w), rules })
      }
      const rules = connectors.flatMap((c) => c.rules ?? [])
      if (rules.length) {
        const { base, edit } = addDeny(text, rules)
        edits.push(edit)
        out = applyEdit(base, edit)
        created.file = text === null
        created.permissions = data.permissions === undefined
        created.deny = !isObj(data.permissions) || data.permissions.deny === undefined
      }
    } else if (ai === 'opencode') {
      const config = readConfigJsonc(file, text)
      const denied = openCodeDenies(config)
      for (const w of wanted) connectors.push({ ...entry(w), rules: [...new Set(w.disabled.map((x) => openCodeTool(w.item.name, x)))].filter((x) => !denied(x)) })
      const rules = connectors.flatMap((c) => c.rules ?? [])
      if (rules.length) {
        const base = text ?? NEW_SETTINGS
        const edit = addPermissions(base, rules)
        edits.push(edit)
        out = applyEdit(base, edit)
        created.file = text === null
        created.permissions = config.permission === undefined
      }
    } else {
      if (ai !== 'codex') readConfigJsonc(file, text)
      out = text ?? ''
      for (const w of wanted) {
        const e = listEdit(ai, out, w.item.name, w.enabled)
        if ('reason' in e) throw new FileError(tx(`Não achei onde escrever as ferramentas de ${w.item.name} em ${file}. Não mudei nada nele.`, `Could not find where to write the tools of ${w.item.name} in ${file}. Nothing changed in it.`))
        edits.push(e.edit)
        connectors.push({ ...entry(w), line: e.line, previous: e.previous })
        out = applyEdit(out, e.edit)
      }
    }
    note(ai, { file, at: now().toISOString(), edits, before: sha(text), after: sha(out), created, connectors })
    try {
      if (out !== null && out !== text) writeConfig(file, out, backups, { expected: text })
    } catch (e) {
      note(ai, null)
      throw e
    }
  }

  return { stateFile, fileOf, current, weigh, reader, plan, release, releaseStored, write }
}

export type ToolFilters = ReturnType<typeof createToolFilters>
