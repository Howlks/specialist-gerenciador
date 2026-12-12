// Create a skill (spec core/create-skill.md): the answers become a SKILL.md from a fixed template (R1, R2), the format
// check reads it back with the same front matter reader the context controller uses (R3, R4), and the security read
// runs the catalog's own rules on it (R5). Saving writes one new folder and one new file and never replaces anything
// (R7). Nothing here asks, prints, measures the computer or touches the network.
import { closeSync, mkdirSync, openSync, readSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { asText, listingCost, parseFrontmatter } from 'specialist-context'
import { overallLevel, scanReadFiles } from '../../../../scripts/security-read.mjs'
import { MANAGER_ROUTER_NAME } from './context-controller.ts'

// The limits of the skills format (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview, read
// 2026-12-12): name up to 64 characters, lowercase letters, numbers and hyphens, no "anthropic" or "claude"; description
// not empty, up to 1,024 characters, no XML tags. The rest are this project's own limits (R1).
export const NAME_MAX = 64
export const DESCRIPTION_MIN = 20
export const DESCRIPTION_MAX = 1024
export const STEPS_MAX = 20
export const EXAMPLES_MAX = 5
export const ITEM_MAX = 300
/** The read limit of the catalog's security check (`operations/catalog-security.md` R4). */
export const FILE_MAX_BYTES = 300 * 1024
/** Words the skills format reserves, anywhere in the name. */
export const RESERVED_WORDS = ['anthropic', 'claude'] as const

export interface SkillAnswers {
  name: string
  description: string
  steps: string[]
  examples?: string[]
  /** Only the user calls the skill (`disable-model-invocation: true`). */
  manual?: boolean
}

export type AnswerField = 'name' | 'description' | 'steps' | 'examples'
export type AnswerErrorId =
  | 'name-invalid' | 'name-long' | 'name-reserved'
  | 'description-short' | 'description-long' | 'description-tag'
  | 'steps-missing' | 'steps-too-many' | 'examples-too-many'
  | 'item-empty' | 'item-long' | 'control'
export interface AnswerError {
  field: AnswerField
  id: AnswerErrorId
}

export type FormatErrorId = 'no-front-matter' | 'name-missing' | 'description-missing' | 'body-empty' | 'file-too-large' | Exclude<AnswerErrorId, 'steps-missing' | 'steps-too-many' | 'examples-too-many' | 'item-empty' | 'item-long'>
/** `sem-licenca` only comes from `skill validate`, which looks at the folder (`skill-validate.ts`). */
export type FormatWarningId = 'name-differs-from-folder' | 'sem-licenca'
export interface FormatCheck {
  errors: { id: FormatErrorId }[]
  warnings: { id: FormatWarningId }[]
}

export type SecurityLevel = 'ok' | 'atencao' | 'risco'
export interface SkillFinding {
  /** The catalog's finding id (`scripts/security-rules.mjs`, `FINDING_LEVEL`). */
  id: string
  level: 'info' | 'atencao' | 'risco'
  line: number | null
  excerpt: string
}
export interface SecurityRead {
  level: SecurityLevel
  findings: SkillFinding[]
}

export interface SkillDraft {
  /** Null when an answer is refused (R1). */
  text: string | null
  answerErrors: AnswerError[]
  format: FormatCheck
  security: SecurityRead
  /** What the skill costs in the AI's skill listing; 0 for a manual skill. */
  tokens: number
  /** True when the draft may not be saved: an answer or format error, or a security finding above `info` (R6). */
  blocked: boolean
}

export type SkillDraftErrorCode = 'answers' | 'blocked' | 'exists' | 'no-folder' | 'write-failed'
export class SkillDraftError extends Error {
  readonly code: SkillDraftErrorCode
  /** `exists`: every `<folder>/<name>` already there; `no-folder`: the folder missing. */
  readonly paths: string[]
  constructor(code: SkillDraftErrorCode, message: string, paths: string[] = []) {
    super(message)
    this.name = 'SkillDraftError'
    this.code = code
    this.paths = paths
  }
}

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
/** C0 and C1 control characters, except tab. */
const CONTROL = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f]/
/** An XML or HTML tag, which the format refuses in the description. */
const TAG = /<\/?[a-z][^<>]*>/i

/** Names Windows refuses as a file or folder name. */
const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
/** Characters as code points, so an emoji counts once. */
const size = (s: string) => [...s].length
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(text) : [])

/** The description as the AI lists it: spaces, tabs and line breaks joined into one space, trimmed. */
export const normalizeDescription = (d: unknown): string => text(d).replace(/\s+/g, ' ').trim()

export function nameErrors(name: string): AnswerErrorId[] {
  const out: AnswerErrorId[] = []
  if (!NAME.test(name)) out.push('name-invalid')
  if (name.length > NAME_MAX) out.push('name-long')
  if (name === MANAGER_ROUTER_NAME || WINDOWS_DEVICE.test(name) || RESERVED_WORDS.some((w) => name.toLowerCase().includes(w))) out.push('name-reserved')
  return out
}

/** Errors of a description already normalized. */
export function descriptionErrors(description: string): AnswerErrorId[] {
  const out: AnswerErrorId[] = []
  if (size(description) < DESCRIPTION_MIN) out.push('description-short')
  if (size(description) > DESCRIPTION_MAX) out.push('description-long')
  if (TAG.test(description)) out.push('description-tag')
  if (CONTROL.test(description)) out.push('control')
  return out
}

/** Errors of one step or example, already trimmed. */
export function itemErrors(item: string): AnswerErrorId[] {
  if (!item) return ['item-empty']
  const out: AnswerErrorId[] = []
  if (size(item) > ITEM_MAX) out.push('item-long')
  if (CONTROL.test(item)) out.push('control')
  return out
}

/** Every refused answer (R1). A missing `manual` counts as false; an unknown field is ignored. */
export function checkAnswers(answers: unknown): AnswerError[] {
  const a = (answers && typeof answers === 'object' ? answers : {}) as Record<string, unknown>
  const out: AnswerError[] = []
  for (const id of nameErrors(text(a.name).trim())) out.push({ field: 'name', id })
  for (const id of descriptionErrors(normalizeDescription(a.description))) out.push({ field: 'description', id })
  const steps = list(a.steps).map((s) => s.trim())
  const examples = list(a.examples).map((s) => s.trim())
  if (!steps.length) out.push({ field: 'steps', id: 'steps-missing' })
  if (steps.length > STEPS_MAX) out.push({ field: 'steps', id: 'steps-too-many' })
  if (examples.length > EXAMPLES_MAX) out.push({ field: 'examples', id: 'examples-too-many' })
  for (const [field, items] of [['steps', steps], ['examples', examples]] as const) {
    for (const id of new Set(items.flatMap(itemErrors))) out.push({ field, id })
  }
  return out
}

/** "pdf-tools" gives "Pdf tools". */
const title = (name: string) => {
  const t = name.replace(/-/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/**
 * The SKILL.md text of valid answers (R2). The description goes in a folded block, indented, so no answer becomes a
 * header line; steps and examples go after `1. ` and `- `. Line ends are `\n`, with one at the end, on every system.
 */
export function buildSkill(answers: SkillAnswers): string {
  if (checkAnswers(answers).length) throw new SkillDraftError('answers', 'The answers have errors: check them before building the skill.')
  const name = answers.name.trim()
  const description = normalizeDescription(answers.description)
  const steps = answers.steps.map((s) => s.trim())
  const examples = (answers.examples ?? []).map((s) => s.trim())
  const lines = ['---', `name: ${name}`, 'description: >-', `  ${description}`]
  if (answers.manual === true) lines.push('disable-model-invocation: true')
  lines.push('---', '', `# ${title(name)}`, '', '## Quando usar', '', description, '', '## Passos', '', ...steps.map((s, i) => `${i + 1}. ${s}`))
  if (examples.length) lines.push('', '## Exemplos', '', ...examples.map((e) => `- ${e}`))
  return lines.join('\n') + '\n'
}

/**
 * The format of a SKILL.md (R4), read as the AIs read it: BOM and CRLF pass. With `folder`, the name of the folder
 * the file is in: a different `name` is a warning, because the AI shows the `name` and the id uses the folder.
 */
export function checkSkill(skill: string, { folder }: { folder?: string } = {}): FormatCheck {
  const errors: FormatCheck['errors'] = []
  const warnings: FormatCheck['warnings'] = []
  if (new TextEncoder().encode(skill).length > FILE_MAX_BYTES) errors.push({ id: 'file-too-large' })
  const { fields, body } = parseFrontmatter(skill)
  if (!/^\ufeff?---\r?\n/.test(skill) || !Object.keys(fields).length) {
    errors.push({ id: 'no-front-matter' })
    return { errors, warnings }
  }
  const name = fields.name === undefined ? null : asText(fields.name).trim()
  if (!name) errors.push({ id: 'name-missing' })
  else for (const id of nameErrors(name)) errors.push({ id: id as FormatErrorId })
  const description = fields.description === undefined ? '' : normalizeDescription(asText(fields.description))
  if (!description) errors.push({ id: 'description-missing' })
  else for (const id of descriptionErrors(description)) errors.push({ id: id as FormatErrorId })
  if (!body.trim()) errors.push({ id: 'body-empty' })
  if (folder !== undefined && name && name !== folder) warnings.push({ id: 'name-differs-from-folder' })
  return { errors, warnings }
}

/** The catalog's security read of a SKILL.md (R5): the instruction rules, no network, no question. */
export function scanSkill(skill: string): SecurityRead {
  const { achados } = scanReadFiles([{ caminho: 'SKILL.md', texto: skill }], '', { max: Infinity })
  return {
    level: overallLevel(achados),
    findings: achados.map((a) => ({ id: a.id, level: a.nivel, line: a.linha ?? null, excerpt: a.trecho ?? '' })),
  }
}

/** Answers to a draft: the text, every check and whether it may be saved (R6). Same answers, same draft. */
export function prepareSkill(answers: SkillAnswers): SkillDraft {
  const answerErrors = checkAnswers(answers)
  if (answerErrors.length) return { text: null, answerErrors, format: { errors: [], warnings: [] }, security: { level: 'ok', findings: [] }, tokens: 0, blocked: true }
  const skill = buildSkill(answers)
  const format = checkSkill(skill, { folder: answers.name.trim() })
  const security = scanSkill(skill)
  const tokens = answers.manual === true ? 0 : listingCost(answers.name.trim(), normalizeDescription(answers.description))
  return { text: skill, answerErrors, format, security, tokens, blocked: format.errors.length > 0 || security.level !== 'ok' }
}

const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '')

/** Where a skill goes: `<folder>/<name>/SKILL.md`. */
export interface SkillTarget {
  folder: string
  /**
   * An existing folder above `folder`: the folders between them are created when missing (an AI's `skills` folder that
   * is not there yet) and removed again if the save fails. Without it, `folder` must exist (`no-folder`).
   */
  base?: string
}

const quietly = (fn: () => void) => {
  try {
    fn()
  } catch {
    // Already gone, or something else went into the folder: it stays.
  }
}

/** Creates `folder` and the missing folders above it, never `base` or above it. Each folder made goes into `created`. */
function makeFolder(folder: string, base: string, created: string[]): void {
  const rel = relative(base, folder)
  if (!rel) return
  if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw new SkillDraftError('no-folder', `${folder} is not inside ${base}: nothing was created.`, [folder])
  try {
    mkdirSync(folder)
    created.push(folder)
  } catch (e) {
    if (codeOf(e) === 'EEXIST') return
    if (codeOf(e) !== 'ENOENT') throw e
    makeFolder(dirname(folder), base, created)
    mkdirSync(folder)
    created.push(folder)
  }
}

/**
 * Saves `<folder>/<name>/SKILL.md` in every target, or in none (R7, R12). It prepares the draft again, without trusting
 * an earlier preview, and refuses a blocked one. First it creates every `<name>` folder without `recursive`, so an
 * existing folder, file or link of that name anywhere gives `exists` naming each one, and only then writes each file
 * with `wx`: nothing that already existed is replaced. Any failure removes every file and folder this save made.
 * Returns the paths of the new files.
 */
export function saveSkillTo(targets: readonly SkillTarget[], answers: SkillAnswers, { writeFile = writeFileSync }: { writeFile?: typeof writeFileSync } = {}): string[] {
  const draft = prepareSkill(answers)
  if (!draft.text) throw new SkillDraftError('answers', 'The answers have errors: nothing was written.')
  if (draft.blocked) throw new SkillDraftError('blocked', 'The skill did not pass the checks: nothing was written.')
  const name = answers.name.trim()
  const created: string[] = []
  const undo = () => created.reverse().forEach((d) => quietly(() => rmdirSync(d)))
  const dirs: string[] = []
  const taken: string[] = []
  for (const { folder, base } of targets) {
    const dir = join(folder, name)
    try {
      if (base !== undefined) makeFolder(resolve(folder), resolve(base), created)
      mkdirSync(dir)
      created.push(dir)
      dirs.push(dir)
    } catch (e) {
      const code = codeOf(e)
      if (code === 'EEXIST') {
        taken.push(dir)
        continue
      }
      undo()
      if (e instanceof SkillDraftError) throw e
      if (code === 'ENOENT' || code === 'ENOTDIR') throw new SkillDraftError('no-folder', `The folder ${folder} does not exist.`, [folder])
      throw new SkillDraftError('write-failed', `Could not create the folder ${dir}.`, [dir])
    }
  }
  if (taken.length) {
    undo()
    throw new SkillDraftError('exists', `${taken.join(', ')} already exists: nothing was replaced.`, taken)
  }
  const files: string[] = []
  for (const dir of dirs) {
    const file = join(dir, 'SKILL.md')
    try {
      writeFile(file, draft.text, { flag: 'wx' })
      files.push(file)
    } catch (e) {
      // A write that failed after wx opened the file leaves part of it: that file is ours. One that was there first
      // (EEXIST: something wrote into the new folder meanwhile) is not, and stays, and so does its folder.
      if (codeOf(e) !== 'EEXIST') files.push(file)
      files.forEach((f) => quietly(() => unlinkSync(f)))
      undo()
      throw new SkillDraftError('write-failed', `Could not write ${file}: nothing was left behind.`, [file])
    }
  }
  return files
}

/** Saves `<folder>/<name>/SKILL.md` in one folder that must exist (R7). Returns the path of the new file. */
export function saveSkill(folder: string, answers: SkillAnswers, options: { writeFile?: typeof writeFileSync } = {}): string {
  return saveSkillTo([{ folder }], answers, options)[0]!
}

/**
 * Up to `max` bytes of an open file, read through its descriptor. `over` is true when the file has more: the rest is
 * never read.
 */
export function readCapped(fd: number, max: number): { bytes: Buffer; over: boolean } {
  const buf = Buffer.alloc(max + 1)
  let n = 0
  while (n < buf.length) {
    const got = readSync(fd, buf, n, buf.length - n, null)
    if (!got) break
    n += got
  }
  return { bytes: buf.subarray(0, Math.min(n, max)), over: n > max }
}

/** The largest answers file `skill create --from` reads (R13). */
export const ANSWERS_FILE_MAX = 64 * 1024
const ANSWER_FIELDS = new Set(['name', 'description', 'steps', 'examples', 'manual'])

export type AnswersFileErrorId = 'unreadable' | 'too-large' | 'not-utf8' | 'json' | 'not-object' | 'unknown-field' | 'missing-field' | 'wrong-type'
export type AnswersFile = { ok: true; answers: SkillAnswers } | { ok: false; id: AnswersFileErrorId; field?: string }

const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string')
const FIELD_TYPE: Record<string, (v: unknown) => boolean> = {
  name: (v) => typeof v === 'string',
  description: (v) => typeof v === 'string',
  steps: strings,
  examples: strings,
  manual: (v) => typeof v === 'boolean',
}

/**
 * The answers of a JSON text, by a strict schema (R13): an object with only `name`, `description` and `steps` (required)
 * and `examples` and `manual`; an unknown field (`__proto__` included) or a value of another type is refused. The
 * content rules are still R1's, checked after this.
 */
export function parseAnswers(text: string): AnswersFile {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    return { ok: false, id: 'json' }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, id: 'not-object' }
  const fields = data as Record<string, unknown>
  const unknown = Object.keys(fields).find((k) => !ANSWER_FIELDS.has(k))
  if (unknown !== undefined) return { ok: false, id: 'unknown-field', field: unknown }
  const missing = ['name', 'description', 'steps'].find((k) => !Object.hasOwn(fields, k))
  if (missing) return { ok: false, id: 'missing-field', field: missing }
  const wrong = Object.keys(fields).find((k) => !FIELD_TYPE[k]!(fields[k]))
  if (wrong) return { ok: false, id: 'wrong-type', field: wrong }
  const answers: SkillAnswers = { name: fields.name as string, description: fields.description as string, steps: fields.steps as string[] }
  if (fields.examples !== undefined) answers.examples = fields.examples as string[]
  if (fields.manual !== undefined) answers.manual = fields.manual as boolean
  return { ok: true, answers }
}

/**
 * The answers file of `skill create --from` (R13): opened once and read through that one descriptor, up to
 * `ANSWERS_FILE_MAX` bytes (a bigger file is refused unread), UTF-8 only, then `parseAnswers`.
 */
export function readAnswersFile(file: string): AnswersFile {
  let fd: number
  try {
    fd = openSync(file, 'r')
  } catch {
    return { ok: false, id: 'unreadable' }
  }
  let read: { bytes: Buffer; over: boolean }
  try {
    read = readCapped(fd, ANSWERS_FILE_MAX)
  } catch {
    return { ok: false, id: 'unreadable' }
  } finally {
    closeSync(fd)
  }
  if (read.over) return { ok: false, id: 'too-large' }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(read.bytes)
  } catch {
    return { ok: false, id: 'not-utf8' }
  }
  return parseAnswers(text)
}
