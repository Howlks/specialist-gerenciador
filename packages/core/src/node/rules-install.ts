// Puts a rule (a Markdown file of the person's) where each AI reads rules, and takes it out again
// (docs/specs/core/rules-and-instructions.md R14 to R21). Everything it writes is a block between two marks: only that block is written,
// changed or removed, and only while it is as this program left it. The plan reads; `applyRule` writes, after a copy of
// what was there.
import { createHash } from 'node:crypto'
import { closeSync, constants, copyFileSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { HOME_FOLDER, REMOVED_FOLDER, claudePaths, codexPaths, cursorPaths, estimateTokens, isProtected, parseFrontmatter, readJson, type Ai, type Environment } from 'specialist-context'
import { hasSecret } from '../backup/secrets.ts'
import { ID_RE } from '../catalog.ts'
import { readInstructionFile } from './instructions.ts'
import { stamp } from './remove-from-ai.ts'

export const MAX_RULE_BYTES = 64 * 1024

/**
 * `noFile`, `unreadable`, `tooBig`, `empty`: the file; `name`: its name cannot be an id; `reserved`: the name is the
 * program's; `scoped`: it is only for some files, which each AI writes in its own way; `marks`: it has our marks in it;
 * `secret`: it has a key or password.
 */
export type RuleErrorCode = 'noFile' | 'unreadable' | 'tooBig' | 'empty' | 'name' | 'reserved' | 'scoped' | 'marks' | 'secret'

export class RuleError extends Error {
  readonly code: RuleErrorCode
  constructor(code: RuleErrorCode, detail = '') {
    super(detail || code)
    this.name = 'RuleError'
    this.code = code
  }
}

export interface Rule {
  name: string
  /** The text without the front matter, with `\n`. */
  text: string
  tokens: number
}

/** The id of a rule: the name of its file without the extension. */
export function ruleName(value: string): string {
  const name = basename(value.replace(/\\/g, '/')).replace(/\.mdc?$/i, '')
  if (!ID_RE.test(name)) throw new RuleError('name', name)
  if (isProtected('rule', name)) throw new RuleError('reserved', name)
  return name
}

const START = '<!-- specialist-agent:rule:'
const END = '<!-- /specialist-agent:rule:'

/** A pattern that is every file: the rule always applies. */
const EVERY_FILE: readonly string[] = ['*', '**', '**/*']

/** The front matter field that makes the rule apply only to some files or cases; null when it always applies. */
function scopedBy(fields: Record<string, unknown>): string | null {
  if (String(fields.alwaysApply) === 'false') return 'alwaysApply'
  if (fields.trigger && fields.trigger !== 'always_on') return 'trigger'
  if (String(fields.alwaysApply) === 'true') return null
  const every = (v: unknown) => (Array.isArray(v) ? v : [v]).some((p) => EVERY_FILE.includes(String(p).trim()))
  return ['paths', 'globs', 'applyTo'].find((k) => fields[k] && !every(fields[k])) ?? null
}

/** Reads the rule to install from a file of the person's. */
export function readRule(file: string): Rule {
  const name = ruleName(file)
  const r = readInstructionFile(file)
  if (r.state === 'missing') throw new RuleError('noFile', file)
  if (r.state === 'unreadable') throw new RuleError('unreadable', r.why)
  return parseRule(name, r.text)
}

/** The rule of a text. Its front matter does not go: each AI has its own. */
export function parseRule(name: string, whole: string): Rule {
  if (Buffer.byteLength(whole) > MAX_RULE_BYTES) throw new RuleError('tooBig')
  if (whole.includes('\0')) throw new RuleError('unreadable', 'UTF-8')
  const { fields, body } = parseFrontmatter(whole)
  const scoped = scopedBy(fields)
  if (scoped) throw new RuleError('scoped', scoped)
  const text = body.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+|\s+$/g, '')
  if (!text) throw new RuleError('empty')
  if (text.includes(START) || text.includes(END)) throw new RuleError('marks')
  if (hasSecret(text)) throw new RuleError('secret')
  return { name, text, tokens: estimateTokens(text) }
}

/** Where an AI reads rules: a folder with a file per rule, or one instructions file they share with the person's text. */
type Place = { folder: string; ext: '.md' | '.mdc'; header?: string } | { files: string[] }

interface Row {
  /** For every project; null when the AI keeps them out of files. */
  user: (env: Environment) => Place | null
  project: (project: string) => Place
  /** Bytes of the file the AI still reads. */
  limit?: number
  /** The file the AI reads only while the one with the rule does not exist. */
  fallback?: (file: string, env: Environment) => string
}

const ALWAYS = '---\ntrigger: always_on\n---\n\n'
/** Codex reads AGENTS.override.md in place of AGENTS.md when it has text. */
const codexFiles = (dir: string): Place => ({ files: [join(dir, 'AGENTS.override.md'), join(dir, 'AGENTS.md')] })

/**
 * One row per AI, each from its official documentation (2026-12-25): Claude Code https://code.claude.com/docs/en/memory,
 * Cursor https://cursor.com/docs/rules, Codex https://learn.chatgpt.com/docs/agent-configuration/agents-md, Antigravity
 * https://antigravity.google/docs/rules, VS Code https://code.visualstudio.com/docs/agent-customization/custom-instructions (project) and
 * https://code.visualstudio.com/docs/agents/reference/custom-instructions-reference (user: the Copilot harness, which is also
 * Copilot CLI's, reads it; the older Local one does not),
 * Gemini CLI https://geminicli.com/docs/cli/gemini-md/, Windsurf https://docs.devin.ai/desktop/devin-local/customizations, OpenCode
 * https://opencode.ai/docs/instructions/. A row counts once the library has the AI (`AIS`).
 */
const ROWS: Record<string, Row> = {
  claude: {
    user: (env) => ({ folder: join(claudePaths(env).dir, 'rules'), ext: '.md' }),
    project: (p) => ({ folder: join(p, '.claude', 'rules'), ext: '.md' }),
  },
  cursor: {
    // Its user rules are in the settings of the app, not in a file.
    user: () => null,
    project: (p) => ({ folder: join(p, '.cursor', 'rules'), ext: '.mdc', header: '---\nalwaysApply: true\n---\n\n' }),
  },
  codex: { user: (env) => codexFiles(codexPaths(env).dir), project: codexFiles, limit: 32_768 },
  antigravity: {
    user: (env) => ({ folder: join(env.home, '.gemini', 'config', 'rules'), ext: '.md', header: ALWAYS }),
    project: (p) => ({ folder: join(p, '.agents', 'rules'), ext: '.md', header: ALWAYS }),
    limit: 24_000,
  },
  vscode: {
    user: (env) => ({ files: [join(env.env.COPILOT_HOME || join(env.home, '.copilot'), 'copilot-instructions.md')] }),
    project: (p) => ({ files: [join(p, '.github', 'copilot-instructions.md')] }),
  },
  'gemini-cli': {
    user: (env) => {
      const folder = join(env.env.GEMINI_CLI_HOME || env.home, '.gemini')
      const named = readJson<{ context?: { fileName?: unknown } } | null>(join(folder, 'settings.json'), {})?.context?.fileName
      const name = Array.isArray(named) ? named[0] : named
      // Only a plain file name: the setting is not a way out of the folder.
      return { files: [join(folder, typeof name === 'string' && name && basename(name) === name ? name : 'GEMINI.md')] }
    },
    project: (p) => ({ files: [join(p, 'GEMINI.md')] }),
  },
  windsurf: {
    user: (env) => ({ folder: join(env.home, '.devin', 'rules'), ext: '.md', header: ALWAYS }),
    project: (p) => ({ folder: join(p, '.devin', 'rules'), ext: '.md', header: ALWAYS }),
  },
  opencode: {
    user: (env) => ({ files: [join(env.env.OPENCODE_CONFIG_DIR || join(env.env.XDG_CONFIG_HOME || join(env.home, '.config'), 'opencode'), 'AGENTS.md')] }),
    project: (p) => ({ files: [join(p, 'AGENTS.md')] }),
    fallback: (file, env) => (env.project && dirname(file) === resolve(env.project) ? join(env.project, 'CLAUDE.md') : join(env.home, '.claude', 'CLAUDE.md')),
  },
}

/** The AIs a rule can go to. A test checks that every AI of the library is here. */
export const RULE_AIS: readonly string[] = Object.keys(ROWS)

/**
 * `noUserFile`: the AI has no file for the user's rules, only for a project's; `noProject`: no project is open; `link`: the
 * file is a link, or a folder of the project leads out of it; `unreadable`; `taken`: a file of that name is there and is
 * not ours; `edited`: the block was changed by hand; `damaged`: its marks are not whole; `absent`: nothing to remove.
 */
export type RuleProblem = 'noUserFile' | 'noProject' | 'link' | 'unreadable' | 'taken' | 'edited' | 'damaged' | 'absent'

/** `create`: a new file; `add`: at the end of the one that exists; `update`: in the place of the block; `deleteFile`: nothing else is in it. */
export type RuleAction = 'create' | 'add' | 'update' | 'same' | 'remove' | 'deleteFile'

export interface RuleTarget {
  /** The AIs asked for that read this file. */
  ais: Ai[]
  file: string
  action: RuleAction
  /** The file as it is now, null when it does not exist. */
  before: string | null
  /** As it will be, null when it goes away. */
  after: string | null
  /** The AI stops reading the file at this size, in bytes. */
  over?: number
  /** This file is no longer read once the new one exists. */
  hides?: string
  /** AGENTS.md of a project: other AIs read it too. */
  shared: boolean
  /** A removed rule that goes back to the file byte for byte (`planRuleReturn`). */
  exact?: true
}

export interface RulePlan {
  name: string
  targets: RuleTarget[]
  problems: { ai: Ai; problem: RuleProblem; file: string }[]
}

const isLink = (file: string) => {
  try {
    return lstatSync(file).isSymbolicLink()
  } catch {
    return false
  }
}

/** A strict UTF-8 text that keeps a byte order mark, so what is not ours goes back byte for byte. */
function readExact(file: string): { text: string; mode: number } | { problem: RuleProblem } | null {
  let fd: number | null = null
  try {
    // What is checked and what is read come from the same open file. Without O_NONBLOCK, a pipe with this name would hold the open.
    fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
    const st = fstatSync(fd)
    if (isLink(file)) return { problem: 'link' }
    if (!st.isFile()) return { problem: 'unreadable' }
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(fd)), mode: st.mode }
  } catch (e) {
    // A link to nothing is there, although the file it leads to is not.
    if (isLink(file)) return { problem: 'link' }
    return ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '') ? null : { problem: 'unreadable' }
  } finally {
    if (fd !== null) closeSync(fd)
  }
}

/** Whether the folders of a file inside the project stay in it: a repository can bring a link that leads elsewhere. */
function staysIn(project: string, file: string): boolean {
  const root = realpathSync(project)
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    let real: string
    try {
      real = realpathSync(dir)
    } catch {
      // A link to nothing: creating the folder would follow it.
      if (lstatSync(dir, { throwIfNoEntry: false })) return false
      continue
    }
    const r = relative(root, real)
    return r === '' || (!r.startsWith('..') && !isAbsolute(r))
  }
}

const print = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16)
const eolOf = (text: string) => (text.includes('\r\n') ? '\r\n' : '\n')

/** `gap`: the line breaks added before the block; `made`: the file was created with it. */
function blockOf({ name, text }: Rule, eol: string, gap: number, made: boolean): string {
  return [`${START}${name} ${print(text)} gap=${gap}${made ? ' new' : ''} -->`, ...text.split('\n'), `${END}${name} -->`].join(eol)
}

interface Found {
  from: number
  to: number
  gap: number
  made: boolean
  text: string
  edited: boolean
}

/** Our block of this rule in a text: null when there is none, `damaged` when its marks are not whole or not alone. */
function findBlock(text: string, name: string): Found | 'damaged' | null {
  const starts = text.split(`${START}${name} `).length - 1
  const ends = text.split(`${END}${name} -->`).length - 1
  if (!starts && !ends) return null
  const id = name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  const m = new RegExp(`(?<=^\\ufeff?|\\n)${START}${id} ([0-9a-f]{16}) gap=([0-2])( new)? -->\\r?\\n([\\s\\S]*?)\\r?\\n${END}${id} -->(?=\\r?\\n|$)`).exec(text)
  if (starts !== 1 || ends !== 1 || !m) return 'damaged'
  return { from: m.index, to: m.index + m[0].length, gap: Number(m[2]), made: !!m[3], text: m[4]!, edited: print(m[4]!) !== m[1] }
}

/** The text without the block and without the line breaks that came with it. */
function without(text: string, b: Found): string {
  let head = text.slice(0, b.from)
  for (let n = 0; n < b.gap && head.endsWith('\n'); n++) head = head.replace(/\r?\n$/, '')
  const tail = text.slice(b.to).replace(/^\r?\n/, '')
  // What the person wrote after the block never joins the line before it.
  return head + (tail && head && !head.endsWith('\n') ? eolOf(text) : '') + tail
}

const placeOf = (ai: Ai, env: Environment, inProject: boolean): Place | RuleProblem => {
  const row = ROWS[ai]
  if (!row) return 'noUserFile'
  if (inProject) return env.project ? row.project(resolve(env.project)) : 'noProject'
  return row.user(env) ?? 'noUserFile'
}

interface Wanted {
  ais: readonly Ai[]
  /** In the open project instead of the person's own folder. */
  project?: boolean
  /** Files as the rules before this one leave them, when several go in the same plan: two of them can share a file. */
  written?: ReadonlyMap<string, string>
}

function plan(env: Environment, name: string, { ais, project = false, written }: Wanted, make: (ai: Ai, place: Place, file: string, now: string | null, block: Found | null) => Omit<RuleTarget, 'ais' | 'file' | 'before' | 'shared'> | RuleProblem): RulePlan {
  const out: RulePlan = { name, targets: [], problems: [] }
  for (const ai of ais) {
    const place = placeOf(ai, env, project)
    if (typeof place === 'string') {
      out.problems.push({ ai, problem: place, file: '' })
      continue
    }
    const files = 'folder' in place ? [join(place.folder, `${name}${place.ext}`)] : place.files
    const read = files.map((file) => ({ file, now: written?.has(file) ? { text: written.get(file)! } : readExact(file) }))
    // The one that has the block; else the first with text, which is the one the AI reads; else the last.
    const has = (r: (typeof read)[number]['now']) => !!r && 'text' in r && findBlock(r.text, name) !== null
    const { file, now } = read.find((r) => has(r.now)) ?? read.find((r) => r.now && ('problem' in r.now || r.now.text.trim())) ?? read.at(-1)!
    const problem = (p: RuleProblem) => void out.problems.push({ ai, problem: p, file })
    if (project && !staysIn(env.project!, file)) {
      problem('link')
      continue
    }
    if (now && 'problem' in now) {
      problem(now.problem)
      continue
    }
    const same = out.targets.find((t) => t.file === file)
    if (same) {
      same.ais.push(ai)
      continue
    }
    const before = now?.text ?? null
    const block = before === null ? null : findBlock(before, name)
    if (block === 'damaged' || block?.edited) {
      problem(block === 'damaged' ? 'damaged' : 'edited')
      continue
    }
    const r = make(ai, place, file, before, block)
    if (typeof r === 'string') problem(r)
    else out.targets.push({ ais: [ai], file, before, shared: project && basename(file).startsWith('AGENTS.'), ...r })
  }
  return out
}

/** What installing the rule would do, AI by AI. Reads only. */
export function planRuleInstall(env: Environment, rule: Rule, wanted: Wanted): RulePlan {
  return plan(env, rule.name, wanted, (ai, place, file, now, block) => {
    const row = ROWS[ai]!
    let action: RuleAction
    let after: string
    if (now === null) {
      action = 'create'
      after = `${'folder' in place ? (place.header ?? '') : ''}${blockOf(rule, '\n', 0, true)}\n`
    } else if (block) {
      const eol = eolOf(now)
      after = now.slice(0, block.from) + blockOf(rule, eol, block.gap, block.made) + now.slice(block.to)
      action = after === now ? 'same' : 'update'
    } else {
      if ('folder' in place) return 'taken'
      const eol = eolOf(now)
      const gap = !now.trim() ? 0 : now.endsWith('\n') ? 1 : 2
      after = now + eol.repeat(gap) + blockOf(rule, eol, gap, false) + eol
      action = 'add'
    }
    const hides = action === 'create' ? row.fallback?.(file, env) : undefined
    return {
      action,
      after,
      ...(row.limit && Buffer.byteLength(after) > row.limit ? { over: row.limit } : {}),
      ...(hides && readInstructionFile(hides).state !== 'missing' ? { hides } : {}),
    }
  })
}

/** What taking the rule out would do, AI by AI. Reads only. */
export function planRuleRemoval(env: Environment, name: string, wanted: Wanted): RulePlan {
  return plan(env, name, wanted, (_ai, place, _file, now, block) => {
    if (now === null || !block) return 'absent'
    const after = left(place, now, block)
    return { action: after === null ? 'deleteFile' : 'remove', after }
  })
}

/** What a removal leaves in the file. A file made for the rule leaves with it (null), unless the person wrote something in it. */
function left(place: Place, now: string, block: Found): string | null {
  const after = without(now, block)
  const rest = after.trim()
  return block.made && (!rest || ('folder' in place && rest === (place.header ?? '').trim())) ? null : after
}

/**
 * What bringing back a removed rule would do, from the copy its removal kept. A file still as the removal left it goes back
 * byte for byte; in one that changed since, only the rule comes in, as an install does. null: the copy has no such rule. Reads only.
 */
export function planRuleReturn(env: Environment, { name, ais, file, copy, project = false }: Wanted & { name: string; file: string; copy: string }): RulePlan | null {
  const kept = readExact(copy)
  const block = kept && 'text' in kept ? findBlock(kept.text, name) : null
  if (!kept || !('text' in kept) || !block || block === 'damaged' || block.edited) return null
  const text = block.text.replace(/\r\n/g, '\n')
  const back = planRuleInstall(env, { name, text, tokens: estimateTokens(text) }, { ais, project })
  const place = placeOf(ais[0]!, env, project)
  for (const t of back.targets) {
    if (t.file !== file || typeof place === 'string' || (t.action !== 'create' && t.action !== 'add') || t.before !== left(place, kept.text, block)) continue
    t.after = kept.text
    t.exact = true
  }
  return back
}

export interface InstalledRule {
  ai: Ai
  name: string
  file: string
}

/** The rules this program put in each AI, by their marks. An AI whose file cannot be read has none. Reads only. */
export function installedRules(env: Environment, { ais, project = false }: Wanted): InstalledRule[] {
  return ais.flatMap((ai): InstalledRule[] => {
    const place = placeOf(ai, env, project)
    if (typeof place === 'string') return []
    let files: string[]
    try {
      files = 'files' in place ? place.files : readdirSync(place.folder).filter((f) => f.endsWith(place.ext)).map((f) => join(place.folder, f))
    } catch {
      return []
    }
    return files.flatMap((file) => {
      const now = readExact(file)
      if (!now || 'problem' in now) return []
      const names = [...now.text.matchAll(new RegExp(`${START}(\\S+) `, 'g'))].map((m) => m[1]!)
      // In a folder, only the file of that name is where the removal looks.
      return [...new Set(names)].filter((n) => ID_RE.test(n) && ('files' in place || basename(file) === `${n}${place.ext}`)).map((name) => ({ ai, name, file }))
    })
  })
}

export interface RuleResult {
  target: RuleTarget
  ok: boolean
  /** The copy of the file as it was. */
  copy?: string
  /** `changed`: the file is no longer as in the plan. */
  error?: string
}

/** A copy of the file in `~/.specialist-agent/removed/<ai>/rules/`, never over another one. */
function keepCopy(env: Environment, t: RuleTarget, now: Date): string {
  const folder = join(env.home, HOME_FOLDER, REMOVED_FOLDER, t.ais[0]!, 'rules')
  mkdirSync(folder, { recursive: true })
  for (let n = 1; ; n++) {
    const to = join(folder, `${stamp(now)}${n > 1 ? `-${n}` : ''}-${basename(t.file)}`)
    try {
      copyFileSync(t.file, to, constants.COPYFILE_EXCL)
      return to
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
}

/** Does the plan the person confirmed. A file that changed since the plan stays as it is. */
export function applyRule(env: Environment, plan: RulePlan, { project = false, now = new Date() }: { project?: boolean; now?: Date } = {}): RuleResult[] {
  return plan.targets
    .filter((t) => t.action !== 'same')
    .map((target): RuleResult => {
      const { file, before, after } = target
      let copy: string | undefined
      try {
        const found = readExact(file)
        if ((found && 'text' in found ? found.text : found) !== before || (project && !staysIn(env.project!, file))) return { target, ok: false, error: 'changed' }
        if (!found || !('text' in found)) {
          mkdirSync(dirname(file), { recursive: true })
          // `wx` fails when anything is already there, a broken link included.
          writeFileSync(file, after!, { flag: 'wx' })
          return { target, ok: true }
        }
        copy = keepCopy(env, target, now)
        if (after === null) unlinkSync(file)
        else {
          const temp = `${file}.${process.pid}.sa-tmp`
          try {
            writeFileSync(temp, after, { flag: 'wx', mode: found.mode })
            renameSync(temp, file)
          } catch (e) {
            try {
              unlinkSync(temp)
            } catch {
              // It was not written, or it already took the place of the file.
            }
            throw e
          }
        }
        return { target, ok: true, copy }
      } catch (e) {
        return { target, ok: false, ...(copy ? { copy } : {}), error: e instanceof Error ? e.message : String(e) }
      }
    })
}
