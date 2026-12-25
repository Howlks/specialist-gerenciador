// Install recipe for an AI other than Claude Code: the catalog commands are written for Claude Code (`-a claude-code`,
// `~/.claude/skills`, `claude mcp add`), and this module turns them into the other AI's way, or says there is none.
// Pure (no node:*): the plan runs the same in the browser. Confirmed in each tool's docs on 2026-12-05:
// - `skills add -a cursor -g` and `-a codex -g` both write to ~/.agents/skills, the folder Cursor and Codex both read. The
//   source says so, not the table in docs/agents.md (which gives ~/.cursor/skills): in vercel-labs/skills
//   src/agents/definitions.ts Cursor has `skillsDir: '.agents/skills'`, so `readsCanonicalGlobally('cursor')` is true and
//   `getAgentBaseDir` in src/agents/installer.ts sends a global install, `--copy` included, to ~/.agents/skills;
// - Codex reads only stdio (`command`) and streamable HTTP (`url`) servers from config.toml: no SSE (developers.openai.com/codex/mcp);
// - Cursor reads `url` in ~/.cursor/mcp.json for both SSE and streamable HTTP servers (cursor.com/docs/context/mcp).
// Confirmed on 2026-12-24, in the same definitions.ts (vercel-labs/skills 1.12.2):
// - `-a github-copilot` (VS Code), `gemini-cli` and `opencode` also write to ~/.agents/skills, which all of them
//   read; `-a antigravity` writes to ~/.gemini/config/skills, Antigravity's own folder;
// - Antigravity does not support SSE servers (antigravity.google/docs/mcp). OpenCode's docs do not say whether a remote
//   server may use SSE (opencode.ai/docs/mcp-servers), so there is no recipe for one. How each AI writes a server is in the
//   specialist-context library (table-adapter.ts), with the source of every path.
import { readMcpField } from './catalog.ts'
import { AI_LABEL, OTHER_AIS, aiSentence, type InstallAi, type OtherAi } from './ais.ts'
import type { CatalogItem, McpServerConfig, OS, Step } from './types.ts'

export type { McpServerConfig } from './types.ts'

export { AI_LABEL, INSTALL_AIS, type InstallAi, type OtherAi } from './ais.ts'

/** Kinds that install into an AI: the plan item gets the destination AI. The others install the same way in any AI. */
export const AI_KINDS: readonly string[] = ['skill', 'mcp', 'plugin', 'mod']

/** Kinds that exist only in Claude Code: no other AI has a recipe for them. Agent files go to `~/.claude/agents`. */
export const CLAUDE_ONLY_KINDS: readonly string[] = ['plugin', 'mod', 'agent']
/** The item goes into an AI; false is a program that runs next to it. */
export const goesIntoAi = (kind: string): boolean => AI_KINDS.includes(kind) || CLAUDE_ONLY_KINDS.includes(kind)

/** Recipe texts. The app swaps them for another language. */
export const RECIPE_TXT = {
  noRecipe: (ai: string) => `Sem receita para o ${ai}`,
  claudeOnly: (ai: string) => `Sem receita para o ${ai}: só no Claude Code`,
  sharedSkills: (folder: string) => `A skill fica em ${folder}, a pasta de skills que ${aiSentence('pt', Infinity, OTHER_AIS)} leem: vale em todos os que estiverem neste computador.`,
}
export type RecipeTexts = typeof RECIPE_TXT
export const RECIPE_TXT_EN: RecipeTexts = {
  noRecipe: (ai) => `No recipe for ${ai}`,
  claudeOnly: (ai) => `No recipe for ${ai}: Claude Code only`,
  sharedSkills: (folder) => `The skill goes to ${folder}, the skills folder ${aiSentence('en', Infinity, OTHER_AIS)} read: it works in every one of them that is on this computer.`,
}

/**
 * The id `skills add -a <id>` knows each AI by. Windsurf goes as `universal`: in skills 1.9.1, the version the catalog runs,
 * `-a windsurf -g` writes to ~/.codeium/windsurf/skills, which its docs no longer list; `universal` writes to ~/.agents/skills,
 * which they do (docs.devin.ai/desktop/cascade/skills), in 1.9.1 and in 1.12.2.
 */
export const SKILLS_AGENT: Record<InstallAi, string> = {
  claude: 'claude-code',
  cursor: 'cursor',
  codex: 'codex',
  antigravity: 'antigravity',
  vscode: 'github-copilot',
  'gemini-cli': 'gemini-cli',
  windsurf: 'universal',
  opencode: 'opencode',
}

/** The skills folder `skills add -a <ai> -g` uses, inside the home folder: a shared one, except Antigravity's (see the top of the file). */
const SHARED_SKILLS: readonly string[] = ['.agents', 'skills']
const skillFolder = (ai: OtherAi): readonly string[] => (ai === 'antigravity' ? ['.gemini', 'config', 'skills'] : SHARED_SKILLS)

/** A skill installed for this AI goes to the folder the other AIs read too. */
export const sharesSkillFolder = (ai: InstallAi): boolean => ai !== 'claude' && skillFolder(ai) === SHARED_SKILLS

/** The AIs with no recipe for a server on the old SSE transport. */
const NO_SSE: readonly OtherAi[] = ['codex', 'antigravity', 'opencode']
/** The AIs whose configuration names the transport: an SSE server carries `type: 'sse'` to the registration. */
const NAMES_TRANSPORT: readonly OtherAi[] = ['vscode', 'gemini-cli', 'windsurf']

const SKILLS_ADD = /(^|\s)skills(@[\w.-]+)?\s+add\s/
const CLAUDE_CODE_AGENT = /(\s)-a\s+claude-code(?=\s|$)/
const CLAUDE_CODE_AGENTS = new RegExp(CLAUDE_CODE_AGENT.source, 'g')

/** Splits a command line into words, with single and double quotes. null when a quote is left open. */
export function splitWords(line: string): string[] | null {
  const out: string[] = []
  let cur = ''
  let quote: '"' | "'" | null = null
  let has = false
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      has = true
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur)
      cur = ''
      has = false
    } else cur += ch
  }
  if (quote) return null
  if (has || cur) out.push(cur)
  return out
}

/** A variable the catalog may set: a switch, on or off. Any other value is refused, so no key or path travels in a line or a link. */
const SWITCH_RE = /^([A-Za-z_][A-Za-z0-9_]*)=(0|1|true|false|on|off)$/

/**
 * Reads `claude mcp add [--env <NAME>=0]... --scope user [--transport http|sse|stdio] <name> -- <command> <args...>` or
 * `... --transport http|sse <name> <url>`. null when the command is anything else, has another flag or another scope.
 */
export function readMcpAdd(line: string): { name: string; transport: 'stdio' | 'http' | 'sse'; config: McpServerConfig } | null {
  const w = splitWords(line.trim())
  if (!w || w[0] !== 'claude' || w[1] !== 'mcp' || w[2] !== 'add') return null
  let transport: 'stdio' | 'http' | 'sse' = 'stdio'
  let scope = false
  const env: Record<string, string> = {}
  let i = 3
  for (; i < w.length && w[i]!.startsWith('-') && w[i] !== '--'; i += 2) {
    const [flag, value] = [w[i]!, w[i + 1]]
    const set = flag === '--env' ? SWITCH_RE.exec(value ?? '') : null
    if (flag === '--scope' && value === 'user') scope = true
    else if (set) env[set[1]!] = set[2]!
    else if (flag === '--transport' && (value === 'http' || value === 'sse' || value === 'stdio')) transport = value
    else return null
  }
  const name = w[i]
  if (!scope || !name || name.startsWith('-')) return null
  const rest = w.slice(i + 1)
  if (transport === 'stdio') {
    if (rest[0] !== '--' || !rest[1]) return null
    return { name, transport, config: { command: rest[1], args: rest.slice(2), ...(Object.keys(env).length ? { env } : {}) } }
  }
  if (Object.keys(env).length || rest.length !== 1 || !/^https?:\/\//.test(rest[0]!)) return null
  return { name, transport, config: { url: rest[0]! } }
}

/**
 * The server an item registers in an AI other than Claude Code: its `mcp` field, with the variables of its `claude mcp add`
 * line. The field has no place for them (an app that does not know a key of it refuses the whole catalog), so a line
 * that sets one this cannot read gives null: the server never goes in without a switch the catalog asked for.
 */
export function catalogServer(m: { mcp?: unknown; i: { c?: unknown } }): McpServerConfig | null {
  const field = readMcpField(m.mcp)
  if (!field || 'url' in field) return field
  const lines = (Array.isArray(m.i.c) ? m.i.c : []).filter((c): c is string => typeof c === 'string' && /^claude\s+mcp\s+add\s/.test(c.trim()))
  const env: Record<string, string> = {}
  for (const line of lines) {
    const add = readMcpAdd(line)
    if (add && 'command' in add.config) Object.assign(env, add.config.env)
    else if (/\s(?:--env|-e)(?:\s|=)/.test(line.split(' -- ')[0]!)) return null
  }
  return Object.keys(env).length ? { ...field, env } : field
}

/** What the AI will run or reach, word by word, for the person to read: the variables first, as in a terminal. */
export const launchWords = (config: McpServerConfig): string[] =>
  'url' in config ? [config.url] : [...Object.entries(config.env ?? {}).map(([k, v]) => `${k}=${v}`), config.command, ...config.args]

/** On Windows the AIs need `cmd /c` to run npx (the same rule as `claude mcp add` in Claude Code). */
export const windowsLaunch = (config: McpServerConfig, os: OS): McpServerConfig =>
  'command' in config && os === 'win' && config.command === 'npx' ? { ...config, command: 'cmd', args: ['/c', 'npx', ...config.args] } : config

export interface RecipeContext {
  os: OS
  base: string
  home: string
  join: (...parts: string[]) => string
  /** How the plan turns a command into a `shell` step (Windows quotes, marketplace). */
  shell: (cmd: string, cwd: string) => Step | null
  /** The steps that take a fresh clone to the analyzed commit (`core/install-plan.md` R25); none while pinning is off. */
  checkout?: (dir: string) => Step[]
  tx?: Partial<RecipeTexts>
}

export type RecipeResult = { steps: Step[] } | { skip: string }

/**
 * The steps of a `skill`, `mcp`, `plugin`, `mod` or `agent` item in an AI other than Claude Code, or the reason there is no recipe.
 * `skill`: the `skills add ... -a claude-code` commands get the AI's own agent id (no command may start with `claude `);
 * `skilldir` clones into the same folder; both end with a note when several AIs share that folder. `mcp`: each `claude mcp add` becomes an `mcp` step (the catalog's `mcp`
 * field wins over the command); the other commands stay. `plugin`, `mod` and `agent`: Claude Code only.
 */
export function aiRecipe(m: CatalogItem, ai: OtherAi, ctx: RecipeContext): RecipeResult {
  const T = { ...RECIPE_TXT, ...(ctx.tx || {}) }
  const label = AI_LABEL[ai]
  const none = { skip: T.noRecipe(label) }
  const i = m.i
  const commands = i.t === 'cmd' ? i.c || [] : []
  const shells = (list: readonly string[]) => list.map((cmd) => ctx.shell(cmd, ctx.base)).filter((s): s is Step => !!s)
  switch (m.kind) {
    case 'plugin':
    case 'mod':
    case 'agent':
      return { skip: T.claudeOnly(label) }
    case 'skill': {
      const folder = skillFolder(ai)
      // A shared folder: a skill installed for one AI shows in the others too, and the plan says so.
      const shared: Step[] = sharesSkillFolder(ai) ? [{ type: 'msg', text: T.sharedSkills(ctx.join('~', ...folder)) }] : []
      if (i.t === 'skilldir' && i.dir && i.url) {
        const dest = ctx.join(ctx.home, ...folder, i.dir)
        return { steps: [{ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, dest], cwd: ctx.base, unlessExists: dest, cloneOf: i.url }, ...(ctx.checkout?.(dest) ?? []), ...shared] }
      }
      if (i.t !== 'cmd' || commands.some((c) => /^claude\s/.test(c.trim()))) return none
      if (!commands.some((c) => SKILLS_ADD.test(c) && CLAUDE_CODE_AGENT.test(c))) return none
      return { steps: [...shells(commands.map((c) => (SKILLS_ADD.test(c) ? c.replace(CLAUDE_CODE_AGENTS, `$1-a ${SKILLS_AGENT[ai]}`) : c))), ...shared] }
    }
    case 'mcp': {
      if (i.t !== 'cmd') return none
      // The catalog's `mcp` field (site/install-with-ai.md R12), read by the same rule as the site's links.
      const field = catalogServer(m)
      const steps: Step[] = []
      for (const c of commands) {
        if (!/^claude\s/.test(c.trim())) {
          steps.push(...shells([c]))
          continue
        }
        const add = readMcpAdd(c)
        const sse = add?.transport === 'sse'
        if (!add || (sse && NO_SSE.includes(ai))) return none
        const config = windowsLaunch(field ?? add.config, ctx.os)
        steps.push({ type: 'mcp', ai, name: add.name, config: sse && 'url' in config && NAMES_TRANSPORT.includes(ai) ? { ...config, type: 'sse' } : config })
      }
      return steps.some((s) => s.type === 'mcp') ? { steps } : none
    }
    default:
      return none
  }
}

/** A made-up computer: only whether there are steps matters here, not what they are. */
const ANY_PC: RecipeContext = { os: 'linux', base: '~', home: '~', join: (...parts) => parts.join('/'), shell: (cmd, cwd) => ({ type: 'shell', cmd, cwd }) as Step }

/** The AIs other than Claude Code that `specialist-agent install <id> --ai <ai>` has steps for, in the order of the list. */
export const recipeAis = (m: { id: string; kind: string; i: object }): OtherAi[] => OTHER_AIS.filter((ai) => 'steps' in aiRecipe(m as unknown as CatalogItem, ai, ANY_PC))

/**
 * The AIs other than Claude Code an item works in. A connector is an open protocol: every one of them, also with a manual
 * install; one only on the old SSE transport, the ones that take it. A skill: where there is a recipe. A rule: all of them,
 * since `rules install` knows where each one reads rules (core/rules-in-catalog.md R3).
 */
export function worksInAis(m: { id: string; kind: string; i: { c?: readonly string[] } }): readonly OtherAi[] {
  if (m.kind === 'mcp') return m.i.c?.some((c) => /--transport sse /.test(c)) ? recipeAis(m) : OTHER_AIS
  if (m.kind === 'rule') return OTHER_AIS
  return m.kind === 'skill' ? recipeAis(m) : []
}
