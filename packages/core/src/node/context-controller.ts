// The manager's context controller: the specialist-context library (Howlks/specialist-agent), with the manager's own
// router and MCP connector. The library owns the rules (inventory, library, profiles, ranking, measuring) and the files
// in ~/.specialist-agent. The manager's names are the library's MANAGER_ROUTER_NAME and MANAGER_SERVER_NAME: the
// `specialist-router` router, which tells the AI to call `find_skills` on the `specialist-agent` connector, run as
// `npx -y specialist-agent mcp --compact`. The library protects both names and removes them on restore like its own.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  MANAGER_SERVER_NAME,
  SERVER_NAME,
  TABLE_AIS,
  buildSecurityReport,
  claudePaths,
  codexPaths,
  createClaudeAdapter,
  createCodexAdapter,
  createController,
  createCursorAdapter,
  createTableAdapter,
  createToolFilters,
  cursorPaths,
  language,
  maskSecrets,
  mcpNamesCost,
  readMeasurements,
  KIND_SEGMENT,
  toolCost,
  MEASUREMENTS_FILE,
  REMOVED_FOLDER,
  type Adapter,
  type Ai,
  type ChangeResult,
  type ContextItem,
  type ControllerOptions,
  type Environment,
  type ItemKind,
  type Lever,
  type OS,
  type Recommendation,
  type ReportItem,
  type ReportSignal,
  type RouterPlan,
  type SecurityReport,
  type Summary,
  type TableAi,
} from 'specialist-context'
import { textsIn } from '../lang.ts'
import { withNewer } from '../newer-types.ts'
import { MANAGER_ROUTER_NAME } from '../skill-text.ts'
import { connectorItems, connectorSummary } from '../connector-items.ts'
import { withInstructions } from './instructions.ts'
import type { Catalog } from '../types.ts'
import { canFilterTools } from '../ais.ts'
import { createItemLinker } from './installed-links.ts'
import { configsOf, freeJson, mixedUp, samePlace } from './connector-configs.ts'

export { MANAGER_ROUTER_NAME, MANAGER_SERVER_NAME }

/** The command name in the library's messages ("specialist-agent library return ..."). */
export const MANAGER_CLI = 'specialist-agent'

// The router's description is what stays in the context all the time: it must be short.
export const MANAGER_ROUTER_DESCRIPTION = 'Task needs a skill, agent or tool not loaded (video, web, data, games...)? Call find_skills, or recommend for what to turn on or install (specialist-agent MCP).'

const ROUTER_BODY = `# Specialist Agent: router

The user's skills, agents and MCP servers that are not needed every day stay in the Specialist Agent library, out of the context.

1. Before work in a new area, call the MCP tool \`find_skills\` with the task in a few words.
2. If an item fits, call \`load_skill\` with its id and follow the instructions it returns.
3. If the task needs several items of one area, call \`activate_profile\` with the suggested profile: it changes nothing, it shows what the profile would turn on and the command the user runs in a terminal to apply it (MCP servers come back in a new session).
4. If nothing stored fits, or the user asks what they need for a task, call \`recommend\` with the task: it says what to turn on, stash or install, and changes nothing. Explain it and ask the user first.

Skip this for simple questions.
`

/** The router's SKILL.md (every AI). */
export const managerRouterSkill = () => `---\nname: ${MANAGER_ROUTER_NAME}\ndescription: ${JSON.stringify(MANAGER_ROUTER_DESCRIPTION)}\n---\n\n${ROUTER_BODY}`

/** Cursor's .mdc rule (Apply Intelligently: only the description stays in the context). */
export const managerRouterRule = () => `---\ndescription: ${JSON.stringify(MANAGER_ROUTER_DESCRIPTION)}\nalwaysApply: false\n---\n\n${ROUTER_BODY}`

/** The connector's arguments, with the short output. */
export const MANAGER_SERVER_ARGS = ['-y', 'specialist-agent', 'mcp', '--compact']

/** The connector command: on Windows the AIs need `cmd /c` to run npx. */
export const managerServerCommand = (os: OS): { command: string; args: string[] } =>
  os === 'win' ? { command: 'cmd', args: ['/c', 'npx', ...MANAGER_SERVER_ARGS] } : { command: 'npx', args: [...MANAGER_SERVER_ARGS] }

const routerIn = (folders: readonly string[]) => folders.some((p) => existsSync(join(p, MANAGER_ROUTER_NAME, 'SKILL.md')))
const hasServer = (base: Adapter) => base.servers().some((s) => s.name === MANAGER_SERVER_NAME)

function claudeRouter(env: Environment, base: Adapter): RouterPlan {
  const p = claudePaths(env)
  // The manager's plugin covers the connector only where Claude Code loads it: on, and of the user or of this project.
  const plugin = () => base.inventory({}).some((i) => i.kind === 'plugin' && i.enabled && i.name.split('@')[0] === MANAGER_SERVER_NAME)
  const value = { type: 'stdio', ...managerServerCommand(env.os) }
  const lever: Lever = { mode: 'json', file: p.json, key: ['mcpServers', MANAGER_SERVER_NAME] }
  return {
    file: join(p.skills, MANAGER_ROUTER_NAME, 'SKILL.md'),
    text: managerRouterSkill(),
    alreadyVisible: routerIn([p.skills]),
    server: hasServer(base) || plugin() ? null : { lever, value },
    registration: { lever, value },
  }
}

function cursorRouter(env: Environment, base: Adapter, { project = false }: { project?: boolean } = {}): RouterPlan {
  const p = cursorPaths(env)
  const registration = { lever: { mode: 'json', file: p.mcp, key: ['mcpServers', MANAGER_SERVER_NAME] } as Lever, value: managerServerCommand(env.os) }
  const server = hasServer(base) ? null : registration
  // With --project it is a rule of the project (.cursor/rules); without, a user skill (valid in every project).
  if (project && env.project) {
    const file = join(env.project, '.cursor', 'rules', `${MANAGER_ROUTER_NAME}.mdc`)
    return { file, text: managerRouterRule(), alreadyVisible: existsSync(file), server, registration }
  }
  // Cursor also reads ~/.agents/skills, ~/.claude/skills and ~/.codex/skills: a router there is already visible.
  return { file: join(p.skills, MANAGER_ROUTER_NAME, 'SKILL.md'), text: managerRouterSkill(), alreadyVisible: routerIn([p.skills, p.agents, p.claude, p.codex]), server, registration }
}

function codexRouter(env: Environment, base: Adapter): RouterPlan {
  const p = codexPaths(env)
  const registration = { lever: { mode: 'toml', file: p.config, table: ['mcp_servers', MANAGER_SERVER_NAME] } as Lever, value: managerServerCommand(env.os) }
  // servers() also reads the inline forms of config.toml: a connector written that way is not appended a second time.
  return { file: join(p.skills, MANAGER_ROUTER_NAME, 'SKILL.md'), text: managerRouterSkill(), alreadyVisible: routerIn([p.skills, p.legacySkills]), server: hasServer(base) ? null : registration, registration }
}

/** Any other AI: the library's plan with the manager's names, in the same folder and the AI's own server shape. */
function tableRouter(env: Environment, base: Adapter): RouterPlan {
  const registration = { lever: base.serverLever!(MANAGER_SERVER_NAME), value: base.serverValue!(managerServerCommand(env.os)) }
  return {
    file: join(dirname(dirname(base.router().file)), MANAGER_ROUTER_NAME, 'SKILL.md'),
    text: managerRouterSkill(),
    // Every user folder the AI reads, the other AIs' included.
    alreadyVisible: base.inventory({}).some((i) => i.kind === 'skill' && i.scope === 'user' && i.name === MANAGER_ROUTER_NAME),
    server: hasServer(base) ? null : registration,
    registration,
  }
}

type Router = (env: Environment, base: Adapter, options?: { project?: boolean }) => RouterPlan

const ROUTERS: Record<Ai, { create: (env: Environment) => Adapter; router: Router }> = {
  claude: { create: createClaudeAdapter, router: claudeRouter },
  cursor: { create: createCursorAdapter, router: cursorRouter },
  codex: { create: createCodexAdapter, router: codexRouter },
  ...(Object.fromEntries(TABLE_AIS.map((ai) => [ai, { create: (env: Environment) => createTableAdapter(ai, env), router: tableRouter }])) as Record<TableAi, { create: (env: Environment) => Adapter; router: Router }>),
}

/** The adapter of an AI as the library makes it (without the manager's router). */
export const adapterOf = (ai: Ai, env: Environment): Adapter => ROUTERS[ai].create(env)

/** The library writes its own connector's name in the router lines: here the connector is the manager's. */
const managerLine = (line: string) => (line.startsWith(`${SERVER_NAME} (MCP`) ? MANAGER_SERVER_NAME + line.slice(SERVER_NAME.length) : line)
/** A rule is read when the session starts, so changing one also asks for a new session. */
const managerLines = <T extends ChangeResult>(r: T): T => ({ ...r, router: r.router.map(managerLine), restartNeeded: r.restartNeeded || [...r.enable, ...r.store].some((i) => i.kind === 'rule') })

const NOT_COMPACT = {
  pt: 'O conector do Specialist Agent roda sem --compact: as respostas dele saem mais longas.',
  en: 'The Specialist Agent connector runs without --compact: its replies come out longer.',
}

/**
 * The library writes its messages (file errors, item reasons, the connector's notes) in the language of SPECIALIST_LANG,
 * or else of the system. The terminal passes its own language, so the library writes in the same one. A variable the
 * person set stays.
 */
export function useManagerLanguage(env: Record<string, string | undefined> = process.env, lang: 'pt' | 'en' = 'pt'): void {
  if (!env.SPECIALIST_LANG) env.SPECIALIST_LANG = lang
}

/** The agent's half: the window shows the library's messages, so its language wins over the one the agent was started with. */
export function setLibraryLanguage(lang: 'pt' | 'en', env: Record<string, string | undefined> = process.env): void {
  env.SPECIALIST_LANG = lang
}

/** The manager's own router and connector (and its plugin): the security report leaves them out, like the library's own. */
const isManagerItem = (kind: ItemKind, name: string) =>
  ((kind === 'skill' || kind === 'rule') && name === MANAGER_ROUTER_NAME) || ((kind === 'mcp' || kind === 'plugin') && name.split('@')[0] === MANAGER_SERVER_NAME)

/**
 * The manager's own expected signal: its connector (or a server of its plugin, `specialist-agent@x › name`) runs
 * `npx -y specialist-agent` without a version, on purpose. Only that one is left out: a plain-text secret or an http:
 * address under the same name stays, and still makes the exit code 2 (R1, R8).
 */
const isManagerSignal = (s: ReportSignal) =>
  s.kind === 'unpinned' && (s.item === MANAGER_SERVER_NAME || s.item.startsWith(`${MANAGER_SERVER_NAME}@`)) && (!s.field || s.field.replace(/@latest$/, '') === MANAGER_SERVER_NAME)

/** The name the manager's connector is read under, so the library does not skip it as the manager's own. */
const STAND_IN = 'specialist-agent-manager-connector'

/** The file system codes a settings file that cannot be read may give; any other cause is the file's content. */
const FS_CODES = ['EACCES', 'EPERM', 'EISDIR', 'ENOTDIR', 'ENOENT', 'EBUSY', 'ELOOP', 'EMFILE', 'ENFILE', 'EIO', 'ENAMETOOLONG']

const UNREADABLE = {
  pt: { json: 'JSON inválido', frontMatter: 'cabeçalho com "hooks" num formato de YAML que não consigo ler', line: (file: string, why: string) => `Não consegui ler ${file} (${why}). Não mudei nada nele.` },
  en: { json: 'invalid JSON', frontMatter: 'front matter with "hooks" in a YAML form I cannot read', line: (file: string, why: string) => `Could not read ${file} (${why}). I changed nothing in it.` },
}

/**
 * Why a settings or hooks file could not be read, as a fixed text. The library's message quotes JSON.parse, which shows
 * a piece of the file around the error (part of a secret, sometimes): the report never carries file content (R5).
 */
export function unreadableReason(file: string, error: string): string {
  const tx = UNREADABLE[language()]
  const code = FS_CODES.find((c) => new RegExp(`\\b${c}\\b`).test(error))
  return tx.line(file, code ?? (/\.md$/i.test(file) ? tx.frontMatter : tx.json))
}

/** The security report without the manager's own router and connector (security-report.md R1), and with fixed reasons for unreadable files (R5). */
export function withoutManagerItems(r: SecurityReport): SecurityReport {
  const keep = (i: ReportItem) => !isManagerItem(i.kind, i.name)
  return {
    ...r,
    fromCatalog: r.fromCatalog.filter(keep),
    atRisk: r.atRisk.filter(keep),
    outside: r.outside.filter(keep),
    signals: r.signals.filter((s) => !isManagerSignal(s)),
    unreadable: r.unreadable.map((u) => ({ file: u.file, error: unreadableReason(u.file, u.error) })),
  }
}

/** What the profile editor shows of a connector (manager/profiles-screen.md R13); `on`: the person's own files do not turn the tool off. */
export interface MeasuredTools {
  /** Only the names load, so that is all each tool weighs. */
  namesOnly: boolean
  tools: { name: string; tokens: number; on: boolean }[]
}

export interface ContextControllerOptions extends Omit<ControllerOptions, 'adapters' | 'cli' | 'catalog'> {
  /** The manager's catalog: the library reads its `items`, `packs` and `themes` as they are. */
  catalog?: Catalog | null
}

/**
 * The library links an item to the catalog by name, and an agent item's agents have their own names: they go in as names
 * to detect, so a profile takes them by the item's categories (core/agents-in-catalog.md R14).
 */
function withAgentNames(asked: Catalog | null | undefined): Catalog | null | undefined {
  // What is installed keeps its link even when only a newer app installs it (core/catalog-validate-download.md R26).
  const catalog = asked && withNewer(asked)
  if (!catalog?.items?.some((m) => m.i?.t === 'agentfile')) return catalog
  return { ...catalog, items: catalog.items.map((m) => (m.i?.t === 'agentfile' ? { ...m, detect: { ...(m.detect as object | undefined), skills: (m.i.agents ?? []).map((a) => a.name) } } : m)) }
}

/**
 * The items with what each connector runs (core/team-policy.md R21): `runs`, the catalog items it is under another name, and
 * a description that says the command when the library's would show only an address or another package. A plugin
 * answers for the connectors it brings.
 */
function withRuns(base: Adapter, items: readonly ContextItem[], catalog: Catalog | null | undefined): ContextItem[] {
  if (!items.some((i) => i.kind === 'mcp' || i.kind === 'plugin')) return [...items]
  const find = configsOf(base)
  const servers = base.allServers?.() ?? []
  const idsOf = (config: unknown, name?: string) => (catalog ? connectorItems(config, catalog.items, name) : [])
  return items.map((i): ContextItem => {
    const configs = i.kind === 'mcp' ? [find(i)] : i.kind === 'plugin' ? servers.filter((s) => s.plugin && s.plugin.id === i.name).map((s) => s.config) : []
    const runs = [...new Set(configs.flatMap((c) => idsOf(c, i.kind === 'mcp' ? i.name : undefined)))].filter((id) => id !== i.catalogId)
    const description = i.kind === 'mcp' ? connectorSummary(configs[0], i.description) : null
    return runs.length || description ? { ...i, ...(description ? { description: maskSecrets(description) } : {}), ...(runs.length ? { runs } : {}) } : i
  })
}

/**
 * The library's controller with the manager's router and connector in each AI. The connector is left out of `servers()`,
 * so measuring never starts it, and `recommendations` also says when it runs without --compact.
 */
export function createContextController(options: ContextControllerOptions = {}) {
  const bases: Partial<Record<Ai, Adapter>> = {}
  // What is installed is recognized and judged even when only a newer app installs it (core/catalog-validate-download.md R26).
  const installed = options.catalog && withNewer(options.catalog)
  /** An item with the catalog's id by the manager's link, when the library's, by the name, has none (team-policy.md R19). */
  const link = createItemLinker({ catalog: installed, home: options.home || homedir() })
  const linked = <T extends ContextItem>(i: T): T => {
    const id = i.catalogId ? null : link(i)
    return id ? { ...i, catalogId: id } : i
  }
  const adapters = Object.fromEntries(
    (Object.keys(ROUTERS) as Ai[]).map((ai) => [
      ai,
      (env: Environment): Adapter => {
        const base = (bases[ai] = ROUTERS[ai].create(env))
        return { ...base, inventory: (m) => withInstructions(ai, env, base.inventory(m).map(linked)), servers: () => base.servers().filter((s) => s.name !== MANAGER_SERVER_NAME), router: (o) => ROUTERS[ai].router(env, base, o) }
      },
    ]),
  ) as Record<Ai, (env: Environment) => Adapter>
  const ctl = createController({ ...options, catalog: withAgentNames(options.catalog) as ControllerOptions['catalog'], adapters, cli: MANAGER_CLI })

  /** A stashed item never went through the inventory: it gets its link here. */
  const withManagerLines = <T extends ChangeResult>(r: T): T => managerLines({ ...r, enable: r.enable.map(linked), store: r.store.map(linked), pinned: r.pinned.map(linked) })
  /** The same, with what each connector runs. */
  const behind = <T extends ChangeResult>(r: T): T => {
    const mark = (list: ContextItem[]) => withRuns(bases[r.ai]!, list, installed)
    const done = withManagerLines(r)
    return { ...done, enable: mark(done.enable), store: mark(done.store) }
  }

  const toolFilters = () => createToolFilters({ root: ctl.root, environment: ctl.environment, lib: ctl.library, ...(options.now ? { now: options.now } : {}) })

  /** The measured tools of each connector of an AI a profile can filter, the stashed ones too, by item id; null: the AI has no filter. */
  function profileTools(ai: Ai): Record<string, MeasuredTools> | null {
    if (!canFilterTools(ai)) return null
    const items = ctl.items(ai)
    const stored = ctl.library.read().stored.filter((g) => g.ai === ai)
    const from = toolFilters().reader(ai, bases[ai]!, readMeasurements(join(ctl.root, MEASUREMENTS_FILE)), stored, items)
    return Object.fromEntries(
      items.flatMap((i) => {
        const r = i.kind === 'mcp' && i.manageable ? from.read(i) : null
        if (!r) return []
        const { namesOnly, tools } = r.m
        return [[i.id, { namesOnly, tools: tools.map((x) => ({ name: x.name, tokens: namesOnly ? mcpNamesCost(i.name, [x]) : toolCost(x), on: !r.off.has(x.name) })) }]]
      }),
    )
  }

  /** The manager's connector is on and its command has no --compact. */
  function notCompact(summaries: readonly Summary[]): Recommendation[] {
    return summaries.flatMap((r) => {
      const on = r.items.some((i) => i.kind === 'mcp' && i.name === MANAGER_SERVER_NAME && i.enabled)
      const config = on ? bases[r.ai]?.servers().find((s) => s.name === MANAGER_SERVER_NAME)?.config : undefined
      const line = config ? [config.command, ...(config.args || [])].filter(Boolean).join(' ') : ''
      return on && !/--compact\b/.test(line) && /specialist-agent\b.*\bmcp\b/.test(line) ? [{ ai: r.ai, text: NOT_COMPACT[language()], savings: 0 }] : []
    })
  }

  /**
   * The signals of the manager's own connector (`specialist-agent`, also a plugin's server of that name). The library
   * skips that name as the manager's, so the same pure `buildSecurityReport` reads it here under a stand-in name:
   * a plain-text secret or an http: address in it still shows and still gives exit 2 (security-report.md R1, R8).
   */
  function managerSignals({ ais, projects = [] }: Parameters<typeof ctl.securityReport>[0]): ReportSignal[] {
    const env = ctl.environment
    const read = (Object.keys(ROUTERS) as Ai[]).filter((ai) => (!ais || ais.includes(ai)) && ctl.present().includes(ai))
    const servers = read.flatMap((ai) => {
      const base = ROUTERS[ai].create(env)
      return (base.allServers?.() ?? base.servers())
        .filter((s) => s.name === MANAGER_SERVER_NAME)
        .map((s) => ({ ai, name: STAND_IN, config: s.config, ...(s.file ? { file: s.file } : {}), ...(s.plugin ? { plugin: s.plugin.id } : {}) }))
    })
    if (!servers.length) return []
    const folders = [...new Set([...projects, ...(env.project ? [env.project] : [])].map((p) => resolve(p)))]
    const r = buildSecurityReport({ date: '', version: '', catalogDate: null, catalog: null, items: [], servers, hooks: null, home: env.home, projects: folders })
    return r.signals.map((s) => ({ ...s, item: s.item.split(STAND_IN).join(MANAGER_SERVER_NAME) }))
  }

  const stop = (pt: string, en: string): never => {
    throw Object.assign(new Error(textsIn(language())(pt, en)), { userInput: true })
  }

  /** The manager's connector is created by the router and leaves with it: never registered or removed as the person's. */
  const notManagerServer = (name: string) => {
    if (String(name ?? '').trim() === MANAGER_SERVER_NAME) stop(`${MANAGER_SERVER_NAME} é o conector do próprio Specialist Agent: quem cria e tira é o roteador. Não mudei nada.`, `${MANAGER_SERVER_NAME} is Specialist Agent's own connector: the router creates and removes it. Nothing changed.`)
  }

  /**
   * Before items come back: the library finds each one by its id, and one stored twice under the same id would bring back
   * the other, which nobody saw and no policy judged. Nothing changes then (core/team-policy.md R21).
   */
  function onlyThese(change: ChangeResult | null): void {
    const [i] = change ? mixedUp(change.enable, ctl.library.read().stored) : []
    if (!i) return
    const id = i.id.replace(/#\d+$/, '')
    const at = join(ctl.library.folder, i.ai)
    stop(
      `${i.name} está guardado mais de uma vez com o mesmo id (${id}), e voltaria o outro no lugar deste. Não mudei nada: os dois continuam em ${at}.`,
      `${i.name} is stored more than once under the same id (${id}), and the other one would come back in its place. Nothing changed: both are still in ${at}.`,
    )
  }

  /**
   * Takes a connector out of its AI's file, with the copy the library keeps. With `item`, that one and no other: the
   * library looks only for the name and takes the first file that has it.
   */
  function removeConnector(ai: Ai, name: string, item?: Pick<ContextItem, 'lever'>): ReturnType<typeof ctl.removeConnector> {
    notManagerServer(name)
    const l = item?.lever
    if (l?.mode !== 'json') return ctl.removeConnector(ai, name)
    const now = ctl.items(ai).filter((i) => i.kind === 'mcp' && i.scope === 'user' && i.name === name && !i.inLibrary)
    if (!now.some((i) => i.manageable && samePlace(i.lever, l))) stop(`${name} não está mais em ${l.file}. Não mudei nada.`, `${name} is no longer in ${l.file}. Nothing changed.`)
    if (samePlace(now[0]!.lever, l)) return ctl.removeConnector(ai, name)
    const backup = freeJson(join(ctl.root, REMOVED_FOLDER, ai, KIND_SEGMENT.mcp), name, options.now?.() ?? new Date())
    ctl.library.removeServer(l, backup)
    return { file: l.file, backup }
  }

  return {
    ...ctl,
    items: (ai: Ai) => withRuns(bases[ai]!, ctl.items(ai).map(linked), installed),
    /** The AI's configuration folder (~/.claude, ~/.cursor, ~/.codex...). */
    folder: (ai: Ai) => ROUTERS[ai].create(ctl.environment).folder,
    register: (...a: Parameters<typeof ctl.register>) => {
      notManagerServer(a[1])
      return ctl.register(...a)
    },
    removeConnector,
    /** The security report of the AIs read, without the manager's router and connector. Reads only (security-report.md R1, R10). */
    securityReport: (...a: Parameters<typeof ctl.securityReport>) => {
      const r = ctl.securityReport(...a)
      return withoutManagerItems({ ...r, signals: [...r.signals, ...managerSignals(a[0])] })
    },
    recommendations: (summaries: readonly Summary[]) => [...ctl.recommendations(summaries), ...notCompact(summaries)].sort((a, b) => b.savings - a.savings),
    ensureRouter: (...a: Parameters<typeof ctl.ensureRouter>) => ctl.ensureRouter(...a).map(managerLine),
    store: (...a: Parameters<typeof ctl.store>) => ctl.store(...a).map(behind),
    unstore: (...[targets, o = {}]: Parameters<typeof ctl.unstore>) => {
      if (!o.simulate) ctl.unstore(targets, { ...o, simulate: true }).forEach(onlyThese)
      return ctl.unstore(targets, o).map(behind)
    },
    context: (...a: Parameters<typeof ctl.context>) => ctl.context(...a).map((s) => ({ ...s, items: withRuns(bases[s.ai]!, s.items, installed) })),
    importLibrary: (...a: Parameters<typeof ctl.importLibrary>) => {
      const r = ctl.importLibrary(...a)
      return { ...r, router: r.router.map(managerLine) }
    },
    /** Whether the person's Claude Code already has a connector with this name: `claude mcp add` would refuse it. */
    hasClaudeConnector: (name: string) => bases.claude?.servers().some((s) => s.name === name) ?? false,
    profilePlan: (...a: Parameters<typeof ctl.profilePlan>) => {
      const p = ctl.profilePlan(...a)
      const mark = (list: ContextItem[]) => withRuns(bases[a[1]]!, list.map(linked), installed)
      return { ...p, enable: mark(p.enable), store: mark(p.store) }
    },
    applyProfile: (...[name, ai, o = {}]: Parameters<typeof ctl.applyProfile>) => {
      if (!o.simulate) onlyThese(ctl.applyProfile(name, ai, { ...o, simulate: true }))
      return behind(ctl.applyProfile(name, ai, o))
    },
    /** The explanation of a profile (item-guide.md R19): it only reads, and the router lines name the manager's connector. */
    explainProfile: (...a: Parameters<typeof ctl.explainProfile>) => {
      const x = ctl.explainProfile(...a)
      return { ...x, change: behind(x.change) }
    },
    restore: (...[ai, o = {}]: Parameters<typeof ctl.restore>) => {
      if (!o.simulate) onlyThese(ctl.restore(ai, { ...o, simulate: true }))
      const r = ctl.restore(ai, o)
      return r && behind(r)
    },
    profileTools,
  }
}

export type ContextController = ReturnType<typeof createContextController>

/**
 * What was looked for when an AI is not on this computer, in both languages; `folder` is its folder and `shown` the way to
 * write it. The library takes ~/.gemini as Antigravity's when only Antigravity's folders are there, and then looks for the
 * two files Gemini CLI writes: saying "the folder was not found" would be false.
 */
export function lookedFor(ai: Ai, folder: string, shown = folder): { pt: string; en: string } {
  if (ai === 'gemini-cli' && existsSync(folder))
    return {
      pt: `a pasta ${shown} só tem arquivos do Antigravity: procurei settings.json e oauth_creds.json nela e não achei nenhum dos dois`,
      en: `the folder ${shown} has only Antigravity's files: settings.json and oauth_creds.json were looked for in it and neither was found`,
    }
  return { pt: `não achei a pasta ${shown}`, en: `the folder ${shown} was not found` }
}
