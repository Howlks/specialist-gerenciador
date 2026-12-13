// What a released commit changed since the previous one (`security.changes`, operations/catalog-security.md R27) and what the
// new version starts to ask for, in three plain categories (manager/rollback-skip-whats-new.md R26 to R28).
// The catalog is downloaded, so every field is checked before use: a malformed one is read as nothing.

/**
 * The instruction files of the security scan (operations/catalog-security.md R7): `SKILL.md`, `CLAUDE.md`, `AGENTS.md` and
 * the `.md` files in `agents/`, `commands/`, `skills/` and `.claude/`. The scan and the manager use this same rule.
 */
export const INSTRUCTION_FILE = /(^|\/)(SKILL\.md|CLAUDE\.md|AGENTS\.md)$|(^|\/)(agents|commands|skills|\.claude)\/.+\.md$/i

/** Each side of an instruction file shown before updating is cut at this many characters (rollback-skip-whats-new.md R28). */
export const INSTRUCTION_TEXT_MAX = 8000

export interface ReleaseChanges {
  /** The previous released commit (40 hex). */
  from: string
  /** The day the released commit moved (YYYY-MM-DD). */
  at: string
  /** Code finding ids the new commit has and the previous one did not. */
  findings: string[]
  /** The two readings used different rules: the findings were not compared. */
  rulesChanged: boolean
  /** Instruction files added, removed or changed (up to 20) and the lines added plus removed in them. */
  instructions: { files: string[]; lines: number } | null
  added: number | null
  removed: number | null
  /** `package.json` scripts that are new or whose command changed. */
  scripts: { file: string; name: string }[]
  /** Tool permissions (`allowed-tools` entries) and hook events the new commit starts to ask for. */
  access: { tools: string[]; hooks: string[] }
}

const COMMIT = /^[0-9a-f]{40}$/
const DAY = /^\d{4}-\d{2}-\d{2}/
const MAX_TEXT = 200

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const texts = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim() && x.length <= MAX_TEXT).slice(0, max) : []
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** The item's `security.changes`, checked field by field; without a valid `from` and `at`, null. */
export function readReleaseChanges(security: unknown): ReleaseChanges | null {
  const c = isObject(security) ? security.changes : null
  if (!isObject(c) || typeof c.from !== 'string' || !COMMIT.test(c.from) || typeof c.at !== 'string' || !DAY.test(c.at)) return null
  const ins = isObject(c.instructions) ? c.instructions : null
  const access = isObject(c.access) ? c.access : {}
  const scripts = Array.isArray(c.scripts)
    ? c.scripts
        .filter((s): s is { file: string; name: string } => isObject(s) && typeof s.file === 'string' && typeof s.name === 'string' && s.file.length <= MAX_TEXT && s.name.length <= MAX_TEXT)
        .slice(0, 10)
        .map((s) => ({ file: s.file, name: s.name }))
    : []
  return {
    from: c.from,
    at: c.at.slice(0, 10),
    findings: texts(c.findings, 30),
    rulesChanged: c.rulesChanged === true,
    instructions: ins ? { files: texts(ins.files, 20), lines: count(ins.lines) ?? 0 } : null,
    added: count(c.added),
    removed: count(c.removed),
    scripts,
    access: { tools: texts(access.tools, 20), hooks: texts(access.hooks, 10) },
  }
}

export type AccessKind = 'internet' | 'terminal' | 'outside'

/** What made a line show: a tool permission or a hook event as written, a `package.json` script, or a finding id. */
export interface AccessReason {
  kind: 'tool' | 'hook' | 'script' | 'finding'
  value: string
}

export const ACCESS_KINDS: readonly AccessKind[] = ['internet', 'terminal', 'outside']

const INTERNET_FINDINGS = new Set(['script-internet', 'envia-dados', 'baixa-e-executa'])
const TERMINAL_FINDINGS = new Set(['hooks', 'sudo'])
const OUTSIDE_FINDINGS = new Set(['credenciais'])

/** `Bash(git add *)` becomes `Bash` and `git add *`; `WebFetch` becomes `WebFetch` and null. */
const toolParts = (entry: string): { name: string; arg: string | null } => {
  const m = /^\s*([A-Za-z][\w-]*)\s*(?:\((.*)\))?\s*$/s.exec(entry)
  return m ? { name: m[1]!, arg: m[2] ?? null } : { name: entry.trim(), arg: null }
}

/**
 * A path outside the project: absolute (`/`, `//`, a drive letter, `\\`), in the home folder (`~`, `$HOME`, `%USERPROFILE%`)
 * or above it (`..`, also after `./`).
 */
const OUTSIDE_PATH = /^\s*(?:[/\\~]|(?:\.[/\\])*\.\.(?:[/\\]|$)|\$HOME\b|\$\{HOME\}|%USERPROFILE%|[A-Za-z]:[\\/])/i

/** Which category a tool permission entry asks for, or null for none of the three. */
export function toolAccess(entry: string): AccessKind | null {
  const { name, arg } = toolParts(entry)
  if (name === 'WebFetch' || name === 'WebSearch') return 'internet'
  if (name === 'Bash' || name === 'PowerShell') return 'terminal'
  if ((name === 'Read' || name === 'Edit' || name === 'Write') && arg != null && OUTSIDE_PATH.test(arg)) return 'outside'
  return null
}

/**
 * What the new version starts to ask for (manager/rollback-skip-whats-new.md R27): internet, terminal commands and files
 * outside the project, each with the reasons that triggered it. A category with no reason stays empty.
 */
export function startsToAsk(c: ReleaseChanges | null): Record<AccessKind, AccessReason[]> {
  const out: Record<AccessKind, AccessReason[]> = { internet: [], terminal: [], outside: [] }
  if (!c) return out
  for (const tool of c.access.tools) {
    const kind = toolAccess(tool)
    if (kind) out[kind].push({ kind: 'tool', value: tool })
  }
  for (const hook of c.access.hooks) out.terminal.push({ kind: 'hook', value: hook })
  for (const s of c.scripts) out.terminal.push({ kind: 'script', value: `${s.file}: ${s.name}` })
  for (const id of new Set(c.findings)) {
    if (INTERNET_FINDINGS.has(id)) out.internet.push({ kind: 'finding', value: id })
    if (TERMINAL_FINDINGS.has(id)) out.terminal.push({ kind: 'finding', value: id })
    if (OUTSIDE_FINDINGS.has(id)) out.outside.push({ kind: 'finding', value: id })
  }
  return out
}
