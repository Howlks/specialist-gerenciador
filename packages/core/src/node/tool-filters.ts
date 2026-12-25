// Which tools of a connector stay on (per-tool-profile.md). The profile's `tools` says it; Claude Code gets the other
// tools in `permissions.deny` of the user's settings.json and Codex gets `enabled_tools` in config.toml. The way back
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
  estimateTokens,
  fullMcpCost,
  language,
  mcpNamesCost,
  measurementKey,
  readConfigJson,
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
} from 'specialist-context'
import { textsIn } from '../lang.ts'
import { NEW_SETTINGS, addDeny, applyEdit, codexToolLists, denyRule, denyRules, isAmbiguousConnector, removeDeny, restoreEnabledTools, setEnabledTools, settingsShape, toolLists, undoEdit, type TextEdit } from './tool-filter-text.ts'

/** The note of what the profile's filters added, inside the controller's home folder. */
export const TOOL_FILTERS_FILE = 'tool-filters.json'

/** Why a connector the profile names in `tools` stays whole. */
export type WholeReason = 'pinned' | 'not-manageable' | 'not-measured' | 'off' | 'no-known-tools' | 'no-filter-in-ai' | 'multiline-value' | 'ambiguous-name'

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
  /** Claude Code: the rules the profile added. */
  rules?: string[]
  /** Codex: the line written and the one it replaced (null: there was none). */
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

/** The configuration of a connector of the inventory, as the adapter reads it (never a plugin's). */
function configsOf(base: Adapter) {
  const all = base.allServers?.() ?? base.servers()
  return (i: ContextItem) => all.find((s) => !s.plugin && s.name === i.name && s.scope === i.scope && (!s.file || s.file === i.path))
}

/** The text without what the profile added. */
function withoutFilter(text: string, f: Filter): string {
  if (sha(text) === f.after) {
    let out: string | null = text
    for (const e of [...f.edits].reverse()) out = out === null ? null : undoEdit(out, e)
    if (out !== null) return out
  }
  // The note was written and the file was not (the program stopped in between): there is nothing to undo.
  if (sha(text) === f.before) return text
  // Someone changed the file after the profile: only what the profile added leaves, and only while it is still there.
  let out = text
  for (const c of f.connectors) if (c.line !== undefined) out = restoreEnabledTools(out, c.connector, c.line, c.previous ?? null)
  const rules = f.connectors.flatMap((c) => c.rules ?? [])
  return rules.length ? removeDeny(out, rules, f.created) : out
}

export function createToolFilters({ root, environment: env, now = () => new Date() }: { root: string; environment: Environment; now?: () => Date }) {
  const stateFile = join(root, TOOL_FILTERS_FILE)
  const fileOf = (ai: Ai): string | null => (ai === 'claude' ? claudePaths(env).settings : ai === 'codex' ? codexPaths(env).config : null)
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
      return withoutFilter(text, f)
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
      const config = server?.config ?? (copy ? readJson<McpConfig | null>(copy, null) : null)
      const m = config ? measured(i, measurements[measurementKey(config, server?.launch)]) : null
      return m && config ? { m, off: offByFiles(ai, i, m.tools, config, user) } : null
    }
    /** The tokens of the connector with the profile's `keep`, or with only what the person's files say. */
    const after = (i: ContextItem, keep?: readonly string[]): number => {
      const r = read(i)
      if (!r) return i.cost ?? i.tokens
      if (!keep) return costWithout(i.name, r.m, r.off)
      // Codex: the profile's list takes the place of the person's `enabled_tools`; `disabled_tools` goes on.
      const own = ai === 'codex' ? new Set(codexToolLists(user, i.name)?.disabled ?? []) : r.off
      return costWithout(i.name, r.m, new Set([...own, ...r.m.tools.map((x) => x.name).filter((x) => !keep.includes(x))]))
    }
    /** Every measured tool of a connector, stored or not, with what it weighs; on: the person's own files do not turn it off. */
    const tools = (i: ContextItem): MeasuredTools | null => {
      const r = read(i)
      return r && { namesOnly: r.m.namesOnly, tools: r.m.tools.map((x) => ({ name: x.name, tokens: toolTokens(i.name, r.m, x), on: !r.off.has(x.name) })) }
    }
    return { user, read, after, tools }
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
      const inCodex = (): WholeReason | null => {
        const e = setEnabledTools(from.user ?? '', i.name, enabled)
        return 'reason' in e ? (e.reason === 'no-table' ? 'not-manageable' : e.reason) : null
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
                    : inCodex()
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
      left = withoutFilter(text, f)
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
    } else {
      out = text ?? ''
      for (const w of wanted) {
        const e = setEnabledTools(out, w.item.name, w.enabled)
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

  return { stateFile, fileOf, current, weigh, reader, plan, release, write }
}

export type ToolFilters = ReturnType<typeof createToolFilters>
