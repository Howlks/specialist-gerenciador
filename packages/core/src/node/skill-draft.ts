// Create a skill (spec core/create-skill.md): the answers become a SKILL.md from a fixed template (R1, R2), the format
// check reads it back with the same front matter reader the context controller uses (R3, R4), and the security read
// runs the catalog's own rules on it (R5). Saving writes one new folder and one new file and never replaces anything
// (R7). Nothing here asks, prints, measures the computer or touches the network.
import { closeSync, mkdirSync, openSync, readSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { asText, listingCost, parseFrontmatter } from 'specialist-context'
import { overallLevel, scanReadFiles } from '../../../../scripts/security-read.mjs'
import { FILE_MAX_BYTES, SkillDraftError, buildSkill, checkAnswers, descriptionErrors, nameErrors, normalizeDescription, type AnswerError, type AnswerErrorId, type SkillAnswers } from '../skill-text.ts'

// The answers, their limits and the text live in `../skill-text.ts`, which also runs in the browser.
export * from '../skill-text.ts'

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

/** The `name` and `description` of a SKILL.md as the AI reads them, empty when missing (R17). */
export function skillHeader(skill: string): { name: string; description: string } {
  const { fields } = parseFrontmatter(skill)
  return {
    name: fields.name === undefined ? '' : asText(fields.name).trim(),
    description: fields.description === undefined ? '' : normalizeDescription(asText(fields.description)),
  }
}

/** The catalog's security read of a SKILL.md (R5): the instruction rules, no network, no question. */
export function scanSkill(skill: string): SecurityRead {
  const { findings } = scanReadFiles([{ caminho: 'SKILL.md', texto: skill }], '', { max: Infinity })
  return {
    level: overallLevel(findings),
    findings: findings.map((a) => ({ id: a.id, level: a.level, line: a.linha ?? null, excerpt: a.trecho ?? '' })),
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
