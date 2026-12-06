// Install recipe for an AI other than Claude Code: the catalog commands are written for Claude Code (`-a claude-code`,
// `~/.claude/skills`, `claude mcp add`), and this module turns them into the Cursor or Codex way, or says there is none.
// Pure (no node:*): the plan runs the same in the browser. Confirmed in each tool's docs on 2026-12-05:
// - `skills add -a cursor -g` and `-a codex -g` both write to ~/.agents/skills, the folder Cursor and Codex both read. The
//   source says so, not the table in docs/agents.md (which gives ~/.cursor/skills): in vercel-labs/skills
//   src/agents/definitions.ts Cursor has `skillsDir: '.agents/skills'`, so `readsCanonicalGlobally('cursor')` is true and
//   `getAgentBaseDir` in src/agents/installer.ts sends a global install, `--copy` included, to ~/.agents/skills;
// - Codex reads only stdio (`command`) and streamable HTTP (`url`) servers from config.toml: no SSE (developers.openai.com/codex/mcp);
// - Cursor reads `url` in ~/.cursor/mcp.json for both SSE and streamable HTTP servers (cursor.com/docs/context/mcp).
import type { CatalogItem, OS, Step } from './types.ts'

/** The AIs an item can be installed in (`core/controller-adapters.md` R24 has the whole vocabulary). */
export const INSTALL_AIS = ['claude', 'cursor', 'codex'] as const
export type InstallAi = (typeof INSTALL_AIS)[number]
export type OtherAi = Exclude<InstallAi, 'claude'>

export const AI_LABEL: Record<InstallAi, string> = { claude: 'Claude Code', cursor: 'Cursor', codex: 'Codex' }

/** Kinds that install into an AI: the plan item gets the destination AI. The others install the same way in any AI. */
export const AI_KINDS: readonly string[] = ['skill', 'mcp', 'plugin', 'mod']

/** The configuration of an MCP server as Cursor and Codex keep it: a command to start, or an address. */
export type McpServerConfig = { command: string; args: string[] } | { url: string }

/** Recipe texts. The app swaps them for another language. */
export const RECIPE_TXT = {
  noRecipe: (ai: string) => `Sem receita para o ${ai}`,
  claudeOnly: (ai: string) => `Sem receita para o ${ai}: só no Claude Code`,
  sharedSkills: (folder: string) => `A skill fica em ${folder}, a pasta de skills que o Cursor e o Codex leem: vale nos dois que estiverem neste computador.`,
}
export type RecipeTexts = typeof RECIPE_TXT

/** The skills folder `skills add -a <ai> -g` uses, inside the home folder: the same for both (see the top of the file). */
const SKILL_FOLDER: Record<OtherAi, readonly string[]> = { cursor: ['.agents', 'skills'], codex: ['.agents', 'skills'] }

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

/**
 * Reads `claude mcp add --scope user [--transport http|sse|stdio] <name> -- <command> <args...>` or
 * `... --transport http|sse <name> <url>`. null when the command is anything else, has another flag or another scope.
 */
export function readMcpAdd(line: string): { name: string; transport: 'stdio' | 'http' | 'sse'; config: McpServerConfig } | null {
  const w = splitWords(line.trim())
  if (!w || w[0] !== 'claude' || w[1] !== 'mcp' || w[2] !== 'add') return null
  let transport: 'stdio' | 'http' | 'sse' = 'stdio'
  let scope = false
  let i = 3
  for (; i < w.length && w[i]!.startsWith('-') && w[i] !== '--'; i += 2) {
    const [flag, value] = [w[i]!, w[i + 1]]
    if (flag === '--scope' && value === 'user') scope = true
    else if (flag === '--transport' && (value === 'http' || value === 'sse' || value === 'stdio')) transport = value
    else return null
  }
  const name = w[i]
  if (!scope || !name || name.startsWith('-')) return null
  const rest = w.slice(i + 1)
  if (transport === 'stdio') {
    if (rest[0] !== '--' || !rest[1]) return null
    return { name, transport, config: { command: rest[1], args: rest.slice(2) } }
  }
  if (rest.length !== 1 || !/^https?:\/\//.test(rest[0]!)) return null
  return { name, transport, config: { url: rest[0]! } }
}

/** The catalog's optional `mcp` field (`install-from-web.md` R14): `{ command, args }` or `{ url }`. */
function mcpField(m: CatalogItem): McpServerConfig | null {
  const f = m.mcp as Record<string, unknown> | undefined
  if (!f || typeof f !== 'object') return null
  if (typeof f.url === 'string' && f.url) return { url: f.url }
  if (typeof f.command === 'string' && f.command && (f.args === undefined || (Array.isArray(f.args) && f.args.every((a) => typeof a === 'string')))) return { command: f.command, args: (f.args as string[] | undefined) ?? [] }
  return null
}

/** On Windows the AIs need `cmd /c` to run npx (the same rule as `claude mcp add` in Claude Code). */
export const windowsLaunch = (config: McpServerConfig, os: OS): McpServerConfig =>
  'command' in config && os === 'win' && config.command === 'npx' ? { command: 'cmd', args: ['/c', 'npx', ...config.args] } : config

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
 * The steps of a `skill`, `mcp`, `plugin` or `mod` item in Cursor or Codex, or the reason there is no recipe.
 * `skill`: the `skills add ... -a claude-code` commands get `-a cursor` or `-a codex` (no command may start with `claude `);
 * `skilldir` clones into ~/.agents/skills; both end with a note that Cursor and Codex share that folder. `mcp`: each `claude mcp add` becomes an `mcp` step (the catalog's `mcp`
 * field wins over the command); the other commands stay. `plugin` and `mod`: Claude Code only.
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
      return { skip: T.claudeOnly(label) }
    case 'skill': {
      // The folder is shared: a skill installed for one of the two shows in the other too, and the plan says so.
      const shared: Step = { type: 'msg', text: T.sharedSkills(ctx.join('~', ...SKILL_FOLDER[ai])) }
      if (i.t === 'skilldir' && i.dir && i.url) {
        const dest = ctx.join(ctx.home, ...SKILL_FOLDER[ai], i.dir)
        return { steps: [{ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, dest], cwd: ctx.base, unlessExists: dest, cloneOf: i.url }, ...(ctx.checkout?.(dest) ?? []), shared] }
      }
      if (i.t !== 'cmd' || commands.some((c) => /^claude\s/.test(c.trim()))) return none
      if (!commands.some((c) => SKILLS_ADD.test(c) && CLAUDE_CODE_AGENT.test(c))) return none
      return { steps: [...shells(commands.map((c) => (SKILLS_ADD.test(c) ? c.replace(CLAUDE_CODE_AGENTS, `$1-a ${ai}`) : c))), shared] }
    }
    case 'mcp': {
      if (i.t !== 'cmd') return none
      const field = mcpField(m)
      const steps: Step[] = []
      for (const c of commands) {
        if (!/^claude\s/.test(c.trim())) {
          steps.push(...shells([c]))
          continue
        }
        const add = readMcpAdd(c)
        if (!add || (add.transport === 'sse' && ai === 'codex')) return none
        steps.push({ type: 'mcp', ai, name: add.name, config: windowsLaunch(field ?? add.config, ctx.os) })
      }
      return steps.some((s) => s.type === 'mcp') ? { steps } : none
    }
    default:
      return none
  }
}
