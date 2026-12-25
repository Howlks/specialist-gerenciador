// The instruction files the AIs read (docs/specs/core/rules-and-instructions.md): what the library's adapters do not
// read (Claude Code's rules folders, `@` imports and AGENTS.md, Cursor's .cursorrules, a file that cannot be read),
// the view of all of them with their token cost, and the file that makes CLAUDE.md read AGENTS.md. Reads only, except
// `writeUnify`, which only creates a file that does not exist.
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  AI_NAME,
  TABLE_AIS,
  claudePaths,
  codexPaths,
  createTableAdapter,
  estimateTokens,
  firstLine,
  isProtected,
  itemId,
  language,
  markdownsIn,
  parseFrontmatter,
  readJson,
  t,
  type Ai,
  type ContextItem,
  type Environment,
  type ItemKind,
  type Scope,
  type TableAi,
} from 'specialist-context'

export type InstructionsErrorCode = 'noAgents' | 'unreadable' | 'exists' | 'write'

/** `noAgents`: no AGENTS.md with text; `unreadable`: it cannot be read; `exists`: CLAUDE.md showed up; `write`: it could not be written. */
export class InstructionsError extends Error {
  readonly code: InstructionsErrorCode
  constructor(code: InstructionsErrorCode, detail = '') {
    super(detail || code)
    this.name = 'InstructionsError'
    this.code = code
  }
}

export type ImportState = 'ok' | 'missing' | 'unreadable'

/** A file an instruction file brings in with `@path`. */
export interface InstructionImport {
  path: string
  tokens: number
  state: ImportState
}

/** An item of the inventory with what the instruction files add to it. */
export interface InstructionItem extends ContextItem {
  /** Claude Code: the files its `@` imports bring; their tokens are already in `tokens`. */
  imports?: InstructionImport[]
  /** The file exists and could not be read: 0 tokens, never moved or replaced. */
  unreadable?: true
}

type Read = { state: 'missing' } | { state: 'unreadable'; why: string } | { state: 'ok'; text: string }

/** The text of a file, telling a missing one from one that cannot be read (no permission, a folder, not UTF-8). */
export function readInstructionFile(file: string): Read {
  let buf: Buffer
  try {
    buf = readFileSync(file)
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? ''
    return code === 'ENOENT' || code === 'ENOTDIR' ? { state: 'missing' } : { state: 'unreadable', why: code }
  }
  try {
    return { state: 'ok', text: new TextDecoder('utf-8', { fatal: true }).decode(buf) }
  } catch {
    return { state: 'unreadable', why: 'UTF-8' }
  }
}

/** The lines of a Markdown text outside fenced code blocks, each with whether it is inside one. */
function fenced(text: string): { line: string; code: boolean }[] {
  let fence: string | null = null
  return text.split(/\r?\n/).map((line) => {
    const m = /^\s*(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence === null) {
      if (!m) return { line, code: false }
      fence = m[1]!
      return { line, code: true }
    }
    if (m && m[1]![0] === fence[0] && m[1]!.length >= fence.length && !m[2]!.trim()) fence = null
    return { line, code: true }
  })
}

/** The text without the block-level HTML comments, which Claude Code strips before loading it. Comments in a code block stay. */
export function withoutComments(text: string): string {
  if (!text.includes('<!--')) return text
  const out: string[] = []
  let inside = false
  for (const { line, code } of fenced(text)) {
    let rest = line
    if (!inside && !code && /^ {0,3}<!--/.test(line)) {
      inside = true
      rest = line.slice(line.indexOf('<!--') + 4)
    }
    if (!inside) out.push(line)
    else if (rest.includes('-->')) {
      inside = false
      const after = rest.slice(rest.indexOf('-->') + 3)
      if (after.trim()) out.push(after)
    }
  }
  return out.join('\n')
}

/**
 * The paths a text imports with `@path`: after a space or at the start of a line, outside code, with `/` or `.` in it. A
 * space in the path is written `\ `; a path with any other backslash, or in quotes, is not imported.
 */
export function importsIn(text: string): string[] {
  const out: string[] = []
  for (const { line, code } of fenced(withoutComments(text))) {
    if (code) continue
    const plain = line.replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, ' ')
    for (const m of plain.matchAll(/(?:^|\s)@((?:\\ |\S)+)/g)) {
      const path = m[1]!.replace(/[.,;:!?)\]]+$/, '').replace(/\\ /g, ' ')
      if (!path || path.includes('\\') || /^["']/.test(path) || !/[/.]/.test(path)) continue
      if (!out.includes(path)) out.push(path)
    }
  }
  return out
}

/** Claude Code follows an import inside an imported file up to four hops from the first one. */
export const MAX_IMPORT_HOPS = 4

const real = (p: string): string => {
  let r = resolve(p)
  try {
    r = realpathSync(p)
  } catch {
    // missing: compared as written
  }
  return process.platform === 'win32' ? r.toLowerCase() : r
}

const isFile = (p: string) => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

/** Every file `text`, read from `file`, brings in. Each file counts once, so a cycle ends. */
export function resolveImports(file: string, text: string, home: string): InstructionImport[] {
  const seen = new Set([real(file)])
  const out: InstructionImport[] = []
  const follow = (from: string, body: string, hop: number) => {
    if (hop > MAX_IMPORT_HOPS) return
    for (const raw of importsIn(body)) {
      const path = raw.startsWith('~/') ? join(home, raw.slice(2)) : isAbsolute(raw) ? raw : resolve(dirname(from), raw)
      const key = real(path)
      if (seen.has(key)) continue
      // `@types/node` or `@team/docs` in a sentence is a name, not a file: only what looks like a path is said to be missing.
      const looksLikeFile = /^(?:~\/|\.{1,2}\/|\/)/.test(raw) || /\.[A-Za-z0-9]{1,8}$/.test(raw)
      if (!isFile(path) && !looksLikeFile) continue
      seen.add(key)
      const r = readInstructionFile(path)
      if (r.state !== 'ok') {
        out.push({ path, tokens: 0, state: r.state })
        continue
      }
      out.push({ path, tokens: estimateTokens(withoutComments(r.text)), state: 'ok' })
      follow(path, r.text, hop + 1)
    }
  }
  follow(file, text, 1)
  return out
}

/** Why an item stays where it is, besides the library's own reasons, in the library's language. */
const TEXT = {
  pt: {
    unreadable: (why: string) => `não deu para ler: ${why === 'UTF-8' ? 'não é UTF-8' : why}`,
    oldRules: 'formato antigo do Cursor: prefira .cursor/rules ou AGENTS.md',
  },
  en: {
    unreadable: (why: string) => `could not read it: ${why === 'UTF-8' ? 'not UTF-8' : why}`,
    oldRules: "Cursor's old format: prefer .cursor/rules or AGENTS.md",
  },
}

function fileItem(ai: Ai, kind: ItemKind, file: string, scope: Scope, name: string, more: Partial<InstructionItem>): InstructionItem {
  return { id: itemId(ai, kind, name.replace(/\//g, ':'), scope), ai, kind, name, description: '', scope, path: file, enabled: true, tokens: 0, tags: [], manageable: false, ...more }
}

/** Claude Code's choice of project instruction files (`/config`, "Project instructions"), kept in the user's settings.json. */
type ProjectInstructions = 'claude-md-or-agents-md' | 'claude-md-and-agents-md' | 'claude-md' | 'managed-only'

function projectInstructions(settingsFile: string): ProjectInstructions {
  const settings = readJson<{ pluginConfigs?: Record<string, { options?: { instructionFiles?: unknown } } | undefined> }>(settingsFile, {})
  for (const id of ['cc-plugin-agents-md@builtin', 'agents-md@builtin']) {
    const v = settings.pluginConfigs?.[id]?.options?.instructionFiles
    if (v === 'claude-md-and-agents-md' || v === 'claude-md' || v === 'managed-only') return v
  }
  return 'claude-md-or-agents-md'
}

/** The folders above `project`, nearest first, without the root of the disk, which Claude Code skips. */
function foldersAbove(project: string): string[] {
  const out: string[] = []
  for (let d = dirname(resolve(project)); dirname(d) !== d; d = dirname(d)) out.push(d)
  return out
}

/**
 * Claude Code's inventory as Claude Code 2.1.277 or newer loads it: the library's items plus the rules folders, the
 * CLAUDE.md of the folders above the project, AGENTS.md when no CLAUDE.md is in the way, and the `@` imports.
 */
export function claudeInstructions(env: Environment, base: readonly ContextItem[]): InstructionItem[] {
  const p = claudePaths(env)
  const tx = TEXT[language()]
  const project = env.project ? resolve(env.project) : null
  const mode = projectInstructions(p.settings)
  const others = base.filter((i) => i.kind !== 'instructions')
  const out: InstructionItem[] = []

  const instructions = (file: string, scope: Scope, name = basename(file)): boolean => {
    const r = readInstructionFile(file)
    if (r.state === 'missing') return false
    if (r.state === 'unreadable') {
      out.push(fileItem('claude', 'instructions', file, scope, name, { unreadable: true, reason: tx.unreadable(r.why) }))
      return true
    }
    if (!r.text.trim()) return true
    const imports = resolveImports(file, r.text, env.home)
    out.push(
      fileItem('claude', 'instructions', file, scope, name, {
        description: firstLine(r.text).slice(0, 120),
        reason: t().reason.instructions,
        tokens: estimateTokens(withoutComments(r.text)) + imports.reduce((n, x) => n + x.tokens, 0),
        ...(imports.length ? { imports } : {}),
      }),
    )
    return true
  }

  if (mode !== 'managed-only') {
    instructions(join(p.dir, 'CLAUDE.md'), 'user')
    if (project) {
      const user = real(join(p.dir, 'CLAUDE.md'))
      const folders = [project, ...foldersAbove(project)]
      const nameOf = (file: string) => relative(project, file).replace(/\\/g, '/')
      let found = false
      for (const dir of folders) {
        for (const file of [join(dir, 'CLAUDE.md'), join(dir, '.claude', 'CLAUDE.md'), join(dir, 'CLAUDE.local.md')]) {
          // ~/.claude/CLAUDE.md is the user's file, not the project's, when the project is below the home folder.
          if (real(file) !== user && instructions(file, 'project', nameOf(file))) found = true
        }
      }
      if (mode === 'claude-md-and-agents-md' || (mode === 'claude-md-or-agents-md' && !found)) {
        const loaded = new Set(out.flatMap((i) => [real(i.path), ...(i.imports ?? []).map((x) => real(x.path))]))
        for (const dir of folders) for (const file of [join(dir, 'AGENTS.md'), join(dir, '.claude', 'AGENTS.md')]) if (!loaded.has(real(file))) instructions(file, 'project', nameOf(file))
      }
    }
  }

  const rules = (dir: string, scope: Scope) => {
    const found = markdownsIn(dir, {
      ai: 'claude',
      kind: 'rule',
      scope,
      manageable: scope === 'user',
      ...(scope === 'project' ? { reason: t().reason.projectRule } : {}),
      // A rule with `paths` loads only when a file that matches is opened.
      cost: (_name, _description, fields, body) => (fields.paths ? 0 : estimateTokens(body)),
    })
    for (const item of found) {
      const r = readInstructionFile(item.path)
      if (r.state === 'unreadable') out.push({ ...item, description: '', tokens: 0, manageable: false, unreadable: true, reason: tx.unreadable(r.why) })
      else {
        const description = item.description || (r.state === 'ok' ? firstLine(parseFrontmatter(r.text).body).slice(0, 120) : '')
        out.push(mode === 'managed-only' ? { ...item, description, tokens: 0, enabled: false } : { ...item, description })
      }
    }
  }
  rules(join(p.dir, 'rules'), 'user')
  if (project && real(join(project, '.claude')) !== real(p.dir)) rules(join(project, '.claude', 'rules'), 'project')
  return [...others, ...out]
}

const isTableAi = (ai: Ai): ai is TableAi => (TABLE_AIS as readonly Ai[]).includes(ai)

/**
 * The instruction files the library reads for each of these AIs (its table-adapter.ts), to find one that cannot be read:
 * the library says nothing about it. `user` starts at the home folder, or at the AI's own folder with `@/`.
 */
const INSTRUCTION_FILES: Record<TableAi, { user: string[]; project: string[] }> = {
  antigravity: { user: ['.gemini/AGENTS.md', '.gemini/GEMINI.md', '@/AGENTS.md', '@/GEMINI.md'], project: ['AGENTS.md', 'GEMINI.md'] },
  vscode: { user: ['@/copilot-instructions.md'], project: ['.github/copilot-instructions.md', 'AGENTS.md'] },
  'gemini-cli': { user: ['@/GEMINI.md'], project: ['GEMINI.md'] },
  windsurf: { user: ['.devin/global_rules.md'], project: ['AGENTS.md', '.devin/global_rules.md', '.windsurfrules'] },
  opencode: { user: ['@/AGENTS.md'], project: ['AGENTS.md'] },
}

/** The instruction files an AI other than Claude Code reads and the library leaves out: .cursorrules, and one that cannot be read. */
function otherInstructions(ai: Ai, env: Environment, base: readonly ContextItem[]): InstructionItem[] {
  const tx = TEXT[language()]
  const out: InstructionItem[] = [...base]
  const project = env.project
  const unreadable = (file: string, scope: Scope) => {
    const r = readInstructionFile(file)
    if (r.state !== 'unreadable') return
    const at = out.findIndex((i) => i.path === file)
    const item = fileItem(ai, 'instructions', file, scope, basename(file), { unreadable: true, reason: tx.unreadable(r.why) })
    if (at >= 0) out[at] = item
    else out.push(item)
  }
  if (ai === 'cursor' && project) {
    const file = join(project, '.cursorrules')
    const r = readInstructionFile(file)
    if (r.state === 'ok' && r.text.trim()) out.push(fileItem('cursor', 'instructions', file, 'project', '.cursorrules', { description: firstLine(r.text).slice(0, 120), tokens: estimateTokens(r.text), reason: tx.oldRules }))
    unreadable(file, 'project')
  }
  if (ai === 'codex') unreadable(join(codexPaths(env).dir, 'AGENTS.md'), 'user')
  if (project && (ai === 'cursor' || ai === 'codex')) unreadable(join(project, 'AGENTS.md'), 'project')
  if (isTableAi(ai) && (project || createTableAdapter(ai, env).present())) {
    const { folder } = createTableAdapter(ai, env)
    for (const f of INSTRUCTION_FILES[ai].user) unreadable(f.startsWith('@/') ? join(folder, f.slice(2)) : join(env.home, ...f.split('/')), 'user')
    if (project) for (const f of INSTRUCTION_FILES[ai].project) unreadable(join(project, ...f.split('/')), 'project')
  }
  return out
}

/** The library's inventory of an AI with what this file adds. An AI without anything to add keeps the library's. */
export const withInstructions = (ai: Ai, env: Environment, base: readonly ContextItem[]): InstructionItem[] => (ai === 'claude' ? claudeInstructions(env, base) : otherInstructions(ai, env, base))

/** `onDemand` costs nothing until a file or the AI asks for it; `always` cannot be stored; `off` is turned off in the AI's settings. */
export type InstructionState = 'on' | 'always' | 'project' | 'onDemand' | 'library' | 'off' | 'unreadable'

export interface InstructionFile {
  id: string
  ai: Ai
  kind: 'instructions' | 'rule'
  name: string
  description: string
  scope: Scope
  path: string
  state: InstructionState
  /** What it adds to every conversation now. */
  tokens: number
  /** What it would add if it were on. */
  cost: number
  /** Goes to the library with `library store <id>` (or comes back with `library return <id>`). */
  manageable: boolean
  reason?: string
  imports: InstructionImport[]
  /** Codex and Antigravity: the file is longer than what the AI reads; the rest is ignored. */
  truncated?: true
}

export interface AiInstructions {
  ai: Ai
  name: string
  /** The tokens of everything here that loads in every conversation. */
  total: number
  files: InstructionFile[]
}

export interface InstructionsView {
  ais: AiInstructions[]
  /** Instruction files of other tools found in the project or in the home folder, read by none of the AIs above. */
  others: { path: string; tokens: number; unreadable?: true }[]
}

const isInstruction = (i: ContextItem): i is InstructionItem => (i.kind === 'instructions' || i.kind === 'rule') && !isProtected(i.kind, i.name)

function stateOf(i: InstructionItem): InstructionState {
  if (i.unreadable) return 'unreadable'
  if (i.inLibrary) return 'library'
  if (!i.enabled) return 'off'
  if (i.tokens === 0) return 'onDemand'
  if (i.scope === 'project') return 'project'
  return i.manageable ? 'on' : 'always'
}

/** Files other tools read, so the person sees them even while no adapter covers the tool. */
const OTHER_PROJECT_FILES = ['AGENTS.md', 'GEMINI.md', '.github/copilot-instructions.md', '.windsurfrules', '.clinerules']
const OTHER_HOME_FILES = ['.gemini/GEMINI.md']

/** What a controller gives this view: the inventory of each AI and where it runs. */
export interface InstructionSource {
  environment: Environment
  present(): Ai[]
  items(ai: Ai): ContextItem[]
}

/** Every instruction and rule file of the AIs asked (the present ones by default), most tokens first. Reads only. */
export function readInstructions(ctl: InstructionSource, ais: readonly Ai[] = ctl.present()): InstructionsView {
  const view: InstructionsView = { ais: [], others: [] }
  const covered = new Set<string>()
  for (const ai of ais) {
    const files = ctl
      .items(ai)
      .filter(isInstruction)
      .map((i): InstructionFile => {
        covered.add(real(i.path))
        for (const x of i.imports ?? []) covered.add(real(x.path))
        const text = (ai === 'codex' || ai === 'antigravity') && i.kind === 'instructions' && !i.unreadable ? readInstructionFile(i.path) : null
        return {
          id: i.id,
          ai,
          kind: i.kind as InstructionFile['kind'],
          name: i.name,
          description: i.description,
          scope: i.scope,
          path: i.path,
          state: stateOf(i),
          tokens: i.enabled ? i.tokens : 0,
          cost: i.cost ?? i.tokens,
          manageable: i.manageable,
          ...(i.reason ? { reason: i.reason } : {}),
          imports: i.imports ?? [],
          ...(text?.state === 'ok' && estimateTokens(text.text) > i.tokens ? { truncated: true as const } : {}),
        }
      })
      .sort((a, b) => b.tokens - a.tokens || a.id.localeCompare(b.id))
    view.ais.push({ ai, name: AI_NAME[ai], total: files.reduce((n, f) => n + f.tokens, 0), files })
  }
  const { home, project } = ctl.environment
  for (const file of [...(project ? OTHER_PROJECT_FILES.map((f) => join(project, ...f.split('/'))) : []), ...OTHER_HOME_FILES.map((f) => join(home, ...f.split('/')))]) {
    if (covered.has(real(file))) continue
    const r = readInstructionFile(file)
    // .clinerules may also be a folder of rules: that one is not an instruction file.
    if (r.state === 'unreadable' && r.why !== 'EISDIR') view.others.push({ path: file, tokens: 0, unreadable: true })
    if (r.state === 'ok' && r.text.trim()) view.others.push({ path: file, tokens: estimateTokens(r.text) })
  }
  return view
}

/** What makes CLAUDE.md read AGENTS.md. */
export const UNIFY_TEXT = '@AGENTS.md\n'

/** `create`: there is no CLAUDE.md; `uses`: it already brings AGENTS.md in; `exists`: it does not, and the person adds the line. */
export interface UnifyPlan {
  status: 'create' | 'uses' | 'exists'
  /** The CLAUDE.md to create, or the one that exists. */
  file: string
  text: string
}

const present = (p: string) => readInstructionFile(p).state !== 'missing'

/** What `writeUnify` would do in this folder. Reads only. */
export function planUnify(folder: string, home: string): UnifyPlan {
  const agents = join(folder, 'AGENTS.md')
  const a = readInstructionFile(agents)
  if (a.state === 'unreadable') throw new InstructionsError('unreadable', a.why)
  if (a.state === 'missing' || !a.text.trim()) throw new InstructionsError('noAgents')
  const target = join(folder, 'CLAUDE.md')
  const files = [target, join(folder, '.claude', 'CLAUDE.md')].filter(present)
  if (!files.length) return { status: 'create', file: target, text: UNIFY_TEXT }
  for (const file of files) {
    const r = readInstructionFile(file)
    if (real(file) === real(agents) || (r.state === 'ok' && resolveImports(file, r.text, home).some((x) => real(x.path) === real(agents)))) return { status: 'uses', file, text: UNIFY_TEXT }
  }
  return { status: 'exists', file: files[0]!, text: UNIFY_TEXT }
}

/** Creates the CLAUDE.md of a `create` plan. A file, folder or link that showed up in the meantime stays as it is. */
export function writeUnify(plan: UnifyPlan): void {
  if (plan.status !== 'create') throw new InstructionsError('exists')
  try {
    mkdirSync(dirname(plan.file), { recursive: true })
    // `wx` fails when anything is already there, a broken link included.
    writeFileSync(plan.file, plan.text, { flag: 'wx' })
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? String(e)
    throw new InstructionsError(code === 'EEXIST' ? 'exists' : 'write', code)
  }
}

/** The Claude Code rule of this name is stored in the library: it comes back from there, not by an install. */
export const ruleInLibrary = (ctl: InstructionSource, name: string): boolean => readInstructions(ctl, ['claude']).ais.some((r) => r.files.some((f) => f.id === `claude:rule:${name}` && f.state === 'library'))
