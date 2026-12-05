// The manager's context controller: the specialist-context library (Howlks/specialist-agent), with the manager's own
// router and MCP connector. The library owns the rules (inventory, library, profiles, ranking, measuring) and the files
// in ~/.specialist-agent. The manager keeps the names its users already have on disk: the `specialist-roteador` router,
// which tells the AI to call `find_skills` on the `specialist-agent` connector, run as `npx -y specialist-agent mcp
// --compact`. The library protects both names and removes them on restore like its own. A router 3.2.0 wrote names the
// old tool names; the connector still answers them (packages/cli/src/mcp/legacy-tools.ts).
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  SERVER_NAME,
  claudePaths,
  codexPaths,
  createClaudeAdapter,
  createCodexAdapter,
  createController,
  createCursorAdapter,
  cursorPaths,
  language,
  type Adapter,
  type Ai,
  type ChangeResult,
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
} from 'specialist-context'
import type { Catalog } from '../types.ts'

export const MANAGER_ROUTER_NAME = 'specialist-roteador'
export const MANAGER_SERVER_NAME = 'specialist-agent'

/** The command name in the library's messages ("specialist-agent library return ..."). */
export const MANAGER_CLI = 'specialist-agent'

// The router's description is what stays in the context all the time: it must be short.
export const MANAGER_ROUTER_DESCRIPTION = 'Task needs a skill, agent or tool not loaded (video, web, data, games...)? Call find_skills (specialist-agent MCP).'

const ROUTER_BODY = `# Specialist Agent: router

The user's skills, agents and MCP servers that are not needed every day stay in the Specialist Agent library, out of the context.

1. Before work in a new area, call the MCP tool \`find_skills\` with the task in a few words.
2. If an item fits, call \`load_skill\` with its id and follow the instructions it returns.
3. If the task needs several items of one area, call \`activate_profile\` with the suggested profile: it changes nothing, it shows what the profile would turn on and the command the user runs in a terminal to apply it (MCP servers come back in a new session).

Skip this for simple questions.
`

/** The router's SKILL.md (Claude Code, Codex and Cursor). */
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

type Router = (env: Environment, base: Adapter, options?: { project?: boolean }) => RouterPlan

const ROUTERS: Record<Ai, { create: (env: Environment) => Adapter; router: Router }> = {
  claude: { create: createClaudeAdapter, router: claudeRouter },
  cursor: { create: createCursorAdapter, router: cursorRouter },
  codex: { create: createCodexAdapter, router: codexRouter },
}

/** The library writes its own connector's name in the router lines: here the connector is the manager's. */
const managerLine = (line: string) => (line.startsWith(`${SERVER_NAME} (MCP`) ? MANAGER_SERVER_NAME + line.slice(SERVER_NAME.length) : line)
const withManagerLines = <T extends ChangeResult>(r: T): T => ({ ...r, router: r.router.map(managerLine) })

const NOT_COMPACT = {
  pt: 'O conector do Specialist Agent roda sem --compact: as respostas dele saem mais longas.',
  en: 'The Specialist Agent connector runs without --compact: its replies come out longer.',
}

/**
 * The library writes its messages (file errors, item reasons, the connector's notes) in the language of SPECIALIST_LANG,
 * or else of the system. The manager's terminal and agent write Portuguese, so the library does too, unless the person
 * set the variable.
 */
export function useManagerLanguage(env: Record<string, string | undefined> = process.env): void {
  if (!env.SPECIALIST_LANG) env.SPECIALIST_LANG = 'pt'
}

/** The manager's own router and connector (and its plugin): the security report leaves them out, like the library's own. */
const isManagerItem = (kind: ItemKind, name: string) =>
  ((kind === 'skill' || kind === 'rule') && name === MANAGER_ROUTER_NAME) || ((kind === 'mcp' || kind === 'plugin') && name.split('@')[0] === MANAGER_SERVER_NAME)

/** A signal of the manager's connector: its own name, or a server of its plugin (`specialist-agent@x › name`). */
const isManagerSignal = (s: ReportSignal) => s.kind !== 'bypass' && (s.item === MANAGER_SERVER_NAME || s.item.startsWith(`${MANAGER_SERVER_NAME}@`))

/** The security report without the manager's own router and connector (security-report.md R1). */
export function withoutManagerItems(r: SecurityReport): SecurityReport {
  const keep = (i: ReportItem) => !isManagerItem(i.kind, i.name)
  return { ...r, fromCatalog: r.fromCatalog.filter(keep), atRisk: r.atRisk.filter(keep), outside: r.outside.filter(keep), signals: r.signals.filter((s) => !isManagerSignal(s)) }
}

export interface ContextControllerOptions extends Omit<ControllerOptions, 'adapters' | 'cli' | 'catalog'> {
  /** The manager's catalog: the library reads only the fields its own (looser) catalog type lists. */
  catalog?: Catalog | null
}

/**
 * The library's controller with the manager's router and connector in each AI. The connector is left out of `servers()`,
 * so measuring never starts it, and `recommendations` also says when it runs without --compact.
 */
export function createContextController(options: ContextControllerOptions = {}) {
  const bases: Partial<Record<Ai, Adapter>> = {}
  const adapters = Object.fromEntries(
    (Object.keys(ROUTERS) as Ai[]).map((ai) => [
      ai,
      (env: Environment): Adapter => {
        const base = (bases[ai] = ROUTERS[ai].create(env))
        return { ...base, servers: () => base.servers().filter((s) => s.name !== MANAGER_SERVER_NAME), router: (o) => ROUTERS[ai].router(env, base, o) }
      },
    ]),
  ) as Record<Ai, (env: Environment) => Adapter>
  const ctl = createController({ ...options, catalog: options.catalog as ControllerOptions['catalog'], adapters, cli: MANAGER_CLI })

  /** The manager's connector is on and its command has no --compact (or the Portuguese --compacto of a connector written before the English names). */
  function notCompact(summaries: readonly Summary[]): Recommendation[] {
    return summaries.flatMap((r) => {
      const on = r.items.some((i) => i.kind === 'mcp' && i.name === MANAGER_SERVER_NAME && i.enabled)
      const config = on ? bases[r.ai]?.servers().find((s) => s.name === MANAGER_SERVER_NAME)?.config : undefined
      const line = config ? [config.command, ...(config.args || [])].filter(Boolean).join(' ') : ''
      return on && !/--compacto?\b/.test(line) && /specialist-agent\b.*\bmcp\b/.test(line) ? [{ ai: r.ai, text: NOT_COMPACT[language()], savings: 0 }] : []
    })
  }

  /** The manager's connector is created by the router and leaves with it: never registered or removed as the person's. */
  const notManagerServer = (name: string) => {
    if (String(name ?? '').trim() === MANAGER_SERVER_NAME) throw Object.assign(new Error(`${MANAGER_SERVER_NAME} é o conector do próprio Specialist Agent: quem cria e tira é o roteador. Não mudei nada.`), { userInput: true })
  }

  return {
    ...ctl,
    /** The AI's configuration folder (~/.claude, ~/.cursor, ~/.codex): the AI counts as present when it exists. */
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
    securityReport: (...a: Parameters<typeof ctl.securityReport>) => withoutManagerItems(ctl.securityReport(...a)),
    recommendations: (summaries: readonly Summary[]) => [...ctl.recommendations(summaries), ...notCompact(summaries)].sort((a, b) => b.savings - a.savings),
    ensureRouter: (...a: Parameters<typeof ctl.ensureRouter>) => ctl.ensureRouter(...a).map(managerLine),
    store: (...a: Parameters<typeof ctl.store>) => ctl.store(...a).map(withManagerLines),
    unstore: (...a: Parameters<typeof ctl.unstore>) => ctl.unstore(...a).map(withManagerLines),
    applyProfile: (...a: Parameters<typeof ctl.applyProfile>) => withManagerLines(ctl.applyProfile(...a)),
    restore: (...a: Parameters<typeof ctl.restore>) => {
      const r = ctl.restore(...a)
      return r && withManagerLines(r)
    },
  }
}

export type ContextController = ReturnType<typeof createContextController>

type PinnedItem = Pick<import('specialist-context').ContextItem, 'id' | 'name' | 'kind'>

/**
 * Whether an item matches a pin of perfis.json (`fixos`): the whole id, the name or the end of the id; a plugin also by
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
