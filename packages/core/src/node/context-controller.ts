// The manager's context controller: the specialist-context library (Howlks/specialist-agent), with the manager's own
// router and MCP connector. The library owns the rules (inventory, library, profiles, ranking, measuring) and the files
// in ~/.specialist-agent. The manager's names are the library's MANAGER_ROUTER_NAME and MANAGER_SERVER_NAME: the
// `specialist-router` router, which tells the AI to call `find_skills` on the `specialist-agent` connector, run as
// `npx -y specialist-agent mcp --compact`. The library protects both names and removes them on restore like its own.
import { existsSync } from 'node:fs'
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
  cursorPaths,
  findProfile,
  language,
  maskSecrets,
  readJson,
  readMeasurements,
  readTextStrict,
  MEASUREMENTS_FILE,
  type Adapter,
  type Ai,
  type ChangeResult,
  type ContextItem,
  type ControllerOptions,
  type Environment,
  type ItemKind,
  type Lever,
  type OS,
  type Profile,
  type Recommendation,
  type ReportItem,
  type ReportSignal,
  type RouterPlan,
  type SecurityReport,
  type Summary,
  type TableAi,
} from 'specialist-context'
import { textsIn } from '../lang.ts'
import { MANAGER_ROUTER_NAME } from '../skill-text.ts'
import { connectorItems, connectorSummary } from '../connector-items.ts'
import { withInstructions } from './instructions.ts'
import type { Catalog } from '../types.ts'
import { configsOf, createToolFilters, storedConfig, toolsFor, type ConnectorItem, type ToolFilterChange, type Wanted } from './tool-filters.ts'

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

/**
 * OpenCode's adapter, writing a new connector as `mcp.<name>`. The library writes `mcp.servers.<name>`, and OpenCode 1.18.0
 * and older refuse to start with it ("Configuration is invalid"); `mcp.<name>` works in every 1.x tried, 1.0.224 to 1.19.6,
 * also next to a `mcp.servers`. A file that already has `mcp.servers` keeps that place: only newer versions open it.
 * Goes away when specialist-context 3.1.1 is on npm: the library then writes it this way itself.
 */
function createOpenCodeAdapter(env: Environment): Adapter {
  const base = createTableAdapter('opencode', env)
  return {
    ...base,
    serverLever(name) {
      const lever = base.serverLever!(name)
      if (lever.mode !== 'json') return lever
      const servers = readJson<{ mcp?: { servers?: { type?: unknown } } }>(lever.file, {})?.mcp?.servers
      // With a `type` it is a connector called "servers", in the older shape.
      const has = !!servers && typeof servers === 'object' && typeof servers.type !== 'string'
      return has ? lever : { ...lever, key: ['mcp', name] }
    },
  }
}

type Router = (env: Environment, base: Adapter, options?: { project?: boolean }) => RouterPlan

const ROUTERS: Record<Ai, { create: (env: Environment) => Adapter; router: Router }> = {
  claude: { create: createClaudeAdapter, router: claudeRouter },
  cursor: { create: createCursorAdapter, router: cursorRouter },
  codex: { create: createCodexAdapter, router: codexRouter },
  ...(Object.fromEntries(TABLE_AIS.map((ai) => [ai, { create: (env: Environment) => (ai === 'opencode' ? createOpenCodeAdapter(env) : createTableAdapter(ai, env)), router: tableRouter }])) as Record<TableAi, { create: (env: Environment) => Adapter; router: Router }>),
}

/** The adapter of an AI as the library makes it (without the manager's router). */
export const adapterOf = (ai: Ai, env: Environment): Adapter => ROUTERS[ai].create(env)

/** The files a profile change touches, with the one that holds its tool filter. */
export const withFilterFile = (files: readonly string[], change: ProfileChangeResult): string[] => {
  const file = change.toolFilters?.file
  return file && !files.includes(file) ? [file, ...files] : [...files]
}

/** The library writes its own connector's name in the router lines: here the connector is the manager's. */
const managerLine = (line: string) => (line.startsWith(`${SERVER_NAME} (MCP`) ? MANAGER_SERVER_NAME + line.slice(SERVER_NAME.length) : line)
/** A rule is read when the session starts, so changing one also asks for a new session. */
const withManagerLines = <T extends ChangeResult>(r: T): T => ({ ...r, router: r.router.map(managerLine), restartNeeded: r.restartNeeded || [...r.enable, ...r.store].some((i) => i.kind === 'rule') })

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

/** The library's change of a profile, plus what it does to the tools of each connector (per-tool-profile.md R16). */
export interface ProfileChangeResult extends ChangeResult {
  /** Only when the profile names tools, or a profile that did leaves. */
  toolFilters?: ToolFilterChange
}

/** A connector's tools in one AI (`context --tools`). `tools` is missing when the connector was never measured. */
export interface ConnectorTools {
  ai: Ai
  item: ContextItem
  tools?: { name: string; tokens: number; on: boolean }[]
}

export interface ContextControllerOptions extends Omit<ControllerOptions, 'adapters' | 'cli' | 'catalog'> {
  /** The manager's catalog: the library reads its `items`, `packs` and `themes` as they are. */
  catalog?: Catalog | null
}

/**
 * The library links an item to the catalog by name, and an agent item's agents have their own names: they go in as names
 * to detect, so a profile takes them by the item's categories (core/agents-in-catalog.md R14).
 */
function withAgentNames(catalog: Catalog | null | undefined): Catalog | null | undefined {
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
  const idsOf = (config: unknown) => (catalog ? connectorItems(config, catalog.items) : [])
  return items.map((i): ContextItem => {
    const configs = i.kind === 'mcp' ? [find(i)?.config ?? (i.inLibrary ? storedConfig(i.path) : null)] : i.kind === 'plugin' ? servers.filter((s) => s.plugin && s.plugin.id === i.name).map((s) => s.config) : []
    const runs = [...new Set(configs.flatMap(idsOf))].filter((id) => id !== i.catalogId)
    const description = i.kind === 'mcp' ? connectorSummary(configs[0], i.description) : null
    return runs.length || description ? { ...i, ...(description ? { description: maskSecrets(description) } : {}), ...(runs.length ? { runs } : {}) } : i
  })
}

/** A connector name that points to none, or to more than one. `userInput`: the terminal prints only the message. */
export class ConnectorNameError extends Error {
  readonly userInput = true
  readonly code: 'not-found' | 'ambiguous'
  constructor(code: 'not-found' | 'ambiguous', message: string) {
    super(message)
    this.name = 'ConnectorNameError'
    this.code = code
  }
}

/**
 * The library's controller with the manager's router and connector in each AI. The connector is left out of `servers()`,
 * so measuring never starts it, and `recommendations` also says when it runs without --compact.
 */
export function createContextController(options: ContextControllerOptions = {}) {
  const bases: Partial<Record<Ai, Adapter>> = {}
  /** Connectors the profile keeps only through its `tools`: the library does not read that key, so it must not stash them. */
  const held = new Set<string>()
  const hold = (ai: Ai, i: ContextItem): ContextItem => (i.kind === 'mcp' && i.scope === 'user' && held.has(`${ai}:${i.name}`) ? { ...i, manageable: false } : i)
  const adapters = Object.fromEntries(
    (Object.keys(ROUTERS) as Ai[]).map((ai) => [
      ai,
      (env: Environment): Adapter => {
        const base = (bases[ai] = ROUTERS[ai].create(env))
        return { ...base, inventory: (m) => withInstructions(ai, env, filters.weigh(ai, base, base.inventory(m), m).map((i) => hold(ai, i))), servers: () => base.servers().filter((s) => s.name !== MANAGER_SERVER_NAME), router: (o) => ROUTERS[ai].router(env, base, o) }
      },
    ]),
  ) as Record<Ai, (env: Environment) => Adapter>
  const ctl = createController({ ...options, catalog: withAgentNames(options.catalog) as ControllerOptions['catalog'], adapters, cli: MANAGER_CLI })
  const filters = createToolFilters({ root: ctl.root, environment: ctl.environment, ...(options.now ? { now: options.now } : {}) })

  /** The profile as the library must read it: a connector in `tools` counts as one in `include` (`exclude` still wins). */
  const withTools = (p: Profile): Profile => (p.tools ? { ...p, include: [...p.include, ...Object.keys(p.tools).map((k) => k.trim())] } : p)
  /** The profile a name points to; an unknown name stays a name, and the library answers with its own error. */
  const target = (name: string | Profile): string | Profile => {
    const p = typeof name === 'string' ? findProfile(ctl.profiles(), name) : name
    return p?.tools ? withTools(p) : name
  }

  const isOnAfter = (r: ChangeResult) => {
    const on = new Set(r.enable.map((i) => i.id))
    const off = new Set(r.store.map((i) => i.id))
    return (i: ContextItem) => on.has(i.id) || (i.enabled && !i.inLibrary && !off.has(i.id))
  }

  /** The library's plan (a simulation) with the tools of each connector and the tokens counted with them (R16). */
  function withFilters(plan: ChangeResult, profile: Profile | null): { result: ProfileChangeResult; wanted: Wanted[] } {
    const { ai } = plan
    if (!profile?.tools && !filters.current(ai)) return { result: plan, wanted: [] }
    const items = ctl.items(ai)
    const from = filters.reader(ai, bases[ai]!, readMeasurements(join(ctl.root, MEASUREMENTS_FILE)), ctl.library.read().stored.filter((g) => g.ai === ai))
    const isOn = isOnAfter(plan)
    // `exclude` wins over `tools`: a connector in both is not asked for.
    const excluded = new Set((profile?.exclude ?? []).map((x) => x.toLowerCase()))
    const asked = items.filter((i) => ![i.id, i.name, i.catalogId].some((x) => x !== undefined && excluded.has(x.toLowerCase())))
    const { change, wanted } = filters.plan({ ai, tools: profile?.tools, items: asked, isOn, isPinned: pinMatch(ctl.profilesConfig().pinned), from })
    const keep = new Map(wanted.map((w) => [w.item.id, w.enabled]))
    const before = (i: ContextItem) => (i.enabled && !i.inLibrary ? i.tokens : 0)
    const connectors = items.filter((i) => i.kind === 'mcp')
    // The library counted each connector as it is now; here, as it is now against as it will be.
    const changed = new Set([...plan.enable, ...plan.store].filter((i) => i.kind === 'mcp').map((i) => i.id))
    const others = plan.savings - plan.store.filter((i) => changed.has(i.id)).reduce((n, i) => n + i.tokens, 0) + plan.enable.filter((i) => changed.has(i.id)).reduce((n, i) => n + (i.cost ?? i.tokens), 0)
    const savings = others + connectors.reduce((n, i) => n + before(i) - (isOn(i) ? from.after(i, keep.get(i.id)) : 0), 0)
    const touched = change.filtered.length > 0 || change.released.length > 0
    return { result: { ...plan, savings, restartNeeded: plan.restartNeeded || touched, toolFilters: change }, wanted }
  }

  /** What was really done, over what was planned: an item that failed counts in neither side. */
  const settle = (planned: ProfileChangeResult, done: ChangeResult, errors: ChangeResult['errors'], filtered: boolean): ProfileChangeResult => {
    const failed = new Set(done.errors.map((e) => e.id))
    const cost = (i: ContextItem) => i.cost ?? i.tokens
    const lost = planned.store.filter((i) => failed.has(i.id)).reduce((n, i) => n + i.tokens, 0) - planned.enable.filter((i) => failed.has(i.id)).reduce((n, i) => n + cost(i), 0)
    return {
      ...planned,
      enable: planned.enable.filter((i) => !failed.has(i.id)),
      store: planned.store.filter((i) => !failed.has(i.id)),
      savings: filtered ? planned.savings - lost : done.savings,
      errors: [...done.errors, ...errors],
      router: done.router,
      simulated: false,
      ...(filtered || !planned.toolFilters ? {} : { toolFilters: { ...planned.toolFilters, filtered: [], file: null } }),
    }
  }

  /** What the library answers about its items, with what each connector runs. */
  const itemsOf = (ai: Ai) => withRuns(bases[ai]!, ctl.items(ai), options.catalog)
  const behind = <T extends ChangeResult>(r: T): T => {
    const mark = (list: ContextItem[]) => withRuns(bases[r.ai]!, list, options.catalog)
    return { ...r, enable: mark(r.enable), store: mark(r.store) }
  }

  const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

  function applyProfile(name: string | Profile, ai: Ai, { simulate = false }: { simulate?: boolean } = {}): ProfileChangeResult {
    const wantedProfile = target(name)
    const profile = typeof wantedProfile === 'string' ? null : wantedProfile
    const simulated = ctl.applyProfile(wantedProfile, ai, { simulate: true })
    const { result: planned, wanted } = withFilters(simulated, profile)
    if (simulate) return withManagerLines(planned)
    if (!planned.toolFilters) return withManagerLines(ctl.applyProfile(name, ai))
    ctl.library.check()
    return withManagerLines(
      ctl.library.operation(() => {
        const file = filters.fileOf(ai)
        const putBack = filters.release(ai)
        const start = file ? readTextStrict(file) : null
        let done: ChangeResult
        try {
          done = applyInLibrary(name, simulated, ai)
        } catch (e) {
          putBack?.()
          throw e
        }
        try {
          const failed = new Set(done.errors.map((e) => e.id))
          // The library already kept the .sa-bak copy of a file it changed in this same operation.
          const backups = new Set(file && readTextStrict(file) !== start ? [file] : [])
          filters.write(ai, wanted.filter((w) => !failed.has(w.item.id)), backups)
          return settle(planned, done, [], true)
        } catch (e) {
          return settle(planned, done, [{ id: `${ai}:mcp`, error: errorText(e) }], false)
        }
      }),
    )
  }

  /** The library's own apply, with the connectors only `tools` keeps: the ones that are on stay, and the stored ones come back. */
  function applyInLibrary(name: string | Profile, planned: ChangeResult, ai: Ai): ChangeResult {
    const own = ctl.applyProfile(name, ai, { simulate: true })
    const ownStore = new Set(own.store.map((i) => i.id))
    const ownEnable = new Set(own.enable.map((i) => i.id))
    const stays = own.store.filter((i) => !planned.store.some((x) => x.id === i.id))
    const comes = planned.enable.filter((i) => !ownEnable.has(i.id))
    for (const i of stays) held.add(`${ai}:${i.name}`)
    let done: ChangeResult
    try {
      done = ctl.applyProfile(name, ai)
    } finally {
      held.clear()
    }
    if (!comes.length) return done
    // Bringing an item back by hand takes it out of the state from before the profiles: here it stays there.
    const state = ctl.library.read().profiles[ai]
    const back = ctl.unstore(comes.map((i) => i.id), { ai, noRouter: true })
    if (state) ctl.library.setProfile(ai, state)
    return { ...done, enable: [...done.enable, ...back.flatMap((r) => r.enable)], errors: [...done.errors, ...back.flatMap((r) => r.errors)], savings: done.savings + back.reduce((n, r) => n + r.savings, 0) }
  }

  /** Storing by hand: a connector the profile's filter is inside of goes to the library with the person's own tools. */
  function store(...[targets, options]: Parameters<typeof ctl.store>): ReturnType<typeof ctl.store> {
    if (options?.simulate) return ctl.store(targets, options).map(withManagerLines)
    return ctl.library.operation(() => {
      const planned = ctl.store(targets, { ...options, simulate: true })
      const released = new Map<Ai, () => void>()
      try {
        for (const r of planned) {
          const putBack = filters.releaseStored(r.ai, r.store)
          if (putBack) released.set(r.ai, putBack)
        }
        const done = ctl.store(targets, options)
        // Nothing left the AI (every item failed): its filter goes back.
        for (const r of done) if (!r.store.length) released.get(r.ai)?.()
        return done.map((r) => withManagerLines(released.has(r.ai) ? asWeighed(r, planned) : r))
      } catch (e) {
        for (const putBack of released.values()) putBack()
        throw e
      }
    })
  }

  /** The items and the savings by what they weighed with the filter on, which is what leaves the context. */
  function asWeighed(r: ChangeResult, planned: readonly ChangeResult[]): ChangeResult {
    const before = new Map(planned.find((p) => p.ai === r.ai)?.store.map((i) => [i.id, i]))
    const items = r.store.map((i) => before.get(i.id) ?? i)
    const sum = (list: readonly { tokens: number }[]) => list.reduce((n, i) => n + i.tokens, 0)
    return { ...r, store: items, savings: r.savings - sum(r.store) + sum(items) }
  }

  function restore(ai: Ai, { simulate = false }: { simulate?: boolean } = {}): ProfileChangeResult | null {
    const before = filters.current(ai)
    if (!before) {
      const r = ctl.restore(ai, { simulate })
      return r && withManagerLines(r)
    }
    // The library may have no profile active (its own terminal took it out): the filter is still undone.
    const nothing: ChangeResult = { ai, enable: [], store: [], pinned: [], errors: [], router: [], savings: 0, restartNeeded: false, simulated: simulate }
    const { result: planned } = withFilters(ctl.restore(ai, { simulate: true }) ?? nothing, null)
    if (simulate) return withManagerLines(planned)
    ctl.library.check()
    return withManagerLines(
      ctl.library.operation(() => {
        const putBack = filters.release(ai)
        try {
          return settle(planned, ctl.restore(ai) ?? { ...nothing, simulated: false }, [], true)
        } catch (e) {
          putBack?.()
          throw e
        }
      }),
    )
  }

  /** The connector a name points to in each AI: the whole id, the name or the end of the id, without case (R15). Reads only. */
  function connectorTools(name: string, ais: readonly Ai[] = ctl.present()): ConnectorTools[] {
    const tx = textsIn(language())
    const wanted = name.trim().toLowerCase()
    const found = ais.flatMap((ai) => {
      const list = ctl.items(ai).filter((i): i is ConnectorItem => i.kind === 'mcp')
      const exact = list.filter((i) => i.id.toLowerCase() === wanted)
      const hits = exact.length ? exact : list.filter((i) => i.name.toLowerCase() === wanted || i.id.toLowerCase().endsWith(':' + wanted))
      if (hits.length > 1) throw new ConnectorNameError('ambiguous', tx(`"${name}" pode ser mais de um conector: ${hits.map((i) => i.id).join(', ')}. Use o id.`, `"${name}" may be more than one connector: ${hits.map((i) => i.id).join(', ')}. Use the id.`))
      return hits.map((item): ConnectorTools => (item.costPerTool ? { ai, item, tools: Object.entries(item.costPerTool).map(([tool, tokens]) => ({ name: tool, tokens, on: !!item.enabledTools?.includes(tool) })) } : { ai, item }))
    })
    if (!found.length) throw new ConnectorNameError('not-found', tx(`Não achei "${name}" entre os conectores. Veja os nomes com: ${MANAGER_CLI} context --all`, `Could not find "${name}" among the connectors. See the names with: ${MANAGER_CLI} context --all`))
    return found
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

  /** The library recommends stashing a connector the active profile does not name: one in its `tools` is named. */
  function keptByTools(summaries: readonly Summary[], r: Recommendation): boolean {
    const s = summaries.find((x) => x.ai === r.ai)
    const tools = s?.profile ? findProfile(ctl.profiles(), s.profile)?.tools : undefined
    const item = tools && s?.items.find((i) => i.kind === 'mcp' && r.command === `library store ${i.id}`)
    return !!item && toolsFor(tools, item) !== null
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

  /** The manager's connector is created by the router and leaves with it: never registered or removed as the person's. */
  const notManagerServer = (name: string) => {
    if (String(name ?? '').trim() === MANAGER_SERVER_NAME) throw Object.assign(new Error(textsIn(language())(`${MANAGER_SERVER_NAME} é o conector do próprio Specialist Agent: quem cria e tira é o roteador. Não mudei nada.`, `${MANAGER_SERVER_NAME} is Specialist Agent's own connector: the router creates and removes it. Nothing changed.`)), { userInput: true })
  }

  return {
    ...ctl,
    /** The AI's configuration folder (~/.claude, ~/.cursor, ~/.codex...). */
    folder: (ai: Ai) => ROUTERS[ai].create(ctl.environment).folder,
    register: (...a: Parameters<typeof ctl.register>) => {
      notManagerServer(a[1])
      return ctl.register(...a)
    },
    removeConnector: (...a: Parameters<typeof ctl.removeConnector>) => {
      notManagerServer(a[1])
      return ctl.removeConnector(...a)
    },
    /** The security report of the AIs read, without the manager's router and connector. Reads only (security-report.md R1, R10). */
    securityReport: (...a: Parameters<typeof ctl.securityReport>) => {
      const r = ctl.securityReport(...a)
      return withoutManagerItems({ ...r, signals: [...r.signals, ...managerSignals(a[0])] })
    },
    recommendations: (summaries: readonly Summary[]) => [...ctl.recommendations(summaries).filter((r) => !keptByTools(summaries, r)), ...notCompact(summaries)].sort((a, b) => b.savings - a.savings),
    ensureRouter: (...a: Parameters<typeof ctl.ensureRouter>) => ctl.ensureRouter(...a).map(managerLine),
    store: (...a: Parameters<typeof store>) => store(...a).map(behind),
    items: itemsOf,
    context: (...a: Parameters<typeof ctl.context>) => ctl.context(...a).map((s) => ({ ...s, items: withRuns(bases[s.ai]!, s.items, options.catalog) })),
    unstore: (...a: Parameters<typeof ctl.unstore>) => ctl.unstore(...a).map((r) => behind(withManagerLines(r))),
    importLibrary: (...a: Parameters<typeof ctl.importLibrary>) => {
      const r = ctl.importLibrary(...a)
      return { ...r, router: r.router.map(managerLine) }
    },
    /** Whether the person's Claude Code already has a connector with this name: `claude mcp add` would refuse it. */
    hasClaudeConnector: (name: string) => bases.claude?.servers().some((s) => s.name === name) ?? false,
    profilePlan: (name: Parameters<typeof ctl.profilePlan>[0], ai: Ai) => {
      const p = ctl.profilePlan(target(name), ai)
      const mark = (list: ContextItem[]) => withRuns(bases[ai]!, list, options.catalog)
      return { ...p, enable: mark(p.enable), store: mark(p.store) }
    },
    applyProfile: (...a: Parameters<typeof applyProfile>) => behind(applyProfile(...a)),
    /** The explanation of a profile (item-guide.md R19): it only reads, and the router lines name the manager's connector. */
    explainProfile: (...a: Parameters<typeof ctl.explainProfile>) => {
      const [name, ai] = a
      const x = ctl.explainProfile(target(name), ai)
      const change = applyProfile(name, ai, { simulate: true })
      const own = typeof name === 'string' ? findProfile(ctl.profiles(), name) : name
      return { ...x, profile: own ?? x.profile, change, files: withFilterFile(x.files, change) }
    },
    restore: (...a: Parameters<typeof restore>) => {
      const r = restore(...a)
      return r && behind(r)
    },
    connectorTools,
  }
}

export type ContextController = ReturnType<typeof createContextController>

type PinnedItem = Pick<import('specialist-context').ContextItem, 'id' | 'name' | 'kind'>

/**
 * Whether an item matches a pin of profiles.json (`pinned`): the whole id, the name or the end of the id; a plugin also by
 * its name before the @. The same match as the library's, which applies pins only to `--all` and profiles and does not
 * export it (more-ais-and-manifest.md, Known failures).
 */
export function pinMatch(pins: readonly string[]): (item: PinnedItem) => boolean {
  const set = pins.map((p) => String(p).trim().toLowerCase()).filter(Boolean)
  return (item) => {
    const id = item.id.toLowerCase()
    const name = item.name.toLowerCase()
    return set.some((a) => id === a || name === a || id.endsWith(':' + a) || (item.kind === 'plugin' && name.split('@')[0] === a))
  }
}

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
