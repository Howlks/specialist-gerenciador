// Create a skill (spec core/create-skill.md): the answers become a SKILL.md from a fixed template (R1, R2), the format
// check reads it back with the same front matter reader the context controller uses (R3, R4), and the security read
// runs the catalog's own rules on it (R5). Saving writes one new folder and one new file and never replaces anything
// (R7). Nothing here asks, prints, measures the computer or touches the network.
import { mkdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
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
export type FormatWarningId = 'name-differs-from-folder'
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
  constructor(code: SkillDraftErrorCode, message: string) {
    super(message)
    this.name = 'SkillDraftError'
    this.code = code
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

/**
 * Saves `<folder>/<name>/SKILL.md` (R7). It prepares the draft again, without trusting an earlier preview, and refuses a
 * blocked one. `folder` must exist; the `<name>` folder must not (a folder, a file or a link: `exists`). It creates the
 * folder and writes the file with `wx`, so nothing that already existed is replaced; a failed write removes the folder
 * it created. Returns the path of the new file.
 */
export function saveSkill(folder: string, answers: SkillAnswers, { writeFile = writeFileSync }: { writeFile?: typeof writeFileSync } = {}): string {
  const draft = prepareSkill(answers)
  if (!draft.text) throw new SkillDraftError('answers', 'The answers have errors: nothing was written.')
  if (draft.blocked) throw new SkillDraftError('blocked', 'The skill did not pass the checks: nothing was written.')
  const dir = join(folder, answers.name.trim())
  try {
    mkdirSync(dir)
  } catch (e) {
    const code = codeOf(e)
    if (code === 'EEXIST') throw new SkillDraftError('exists', `${dir} already exists: nothing was replaced.`)
    if (code === 'ENOENT' || code === 'ENOTDIR') throw new SkillDraftError('no-folder', `The folder ${folder} does not exist.`)
    throw new SkillDraftError('write-failed', `Could not create the folder ${dir}.`)
  }
  const file = join(dir, 'SKILL.md')
  try {
    writeFile(file, draft.text, { flag: 'wx' })
  } catch {
    // A write that failed after wx opened the file leaves part of it: that file is ours, so it goes, then the folder.
    for (const remove of [() => unlinkSync(file), () => rmdirSync(dir)]) {
      try {
        remove()
      } catch {
        // Nothing there (the open itself failed), or something else went into the folder: it stays.
      }
    }
    throw new SkillDraftError('write-failed', `Could not write ${file}: nothing was left behind.`)
  }
  return file
}
