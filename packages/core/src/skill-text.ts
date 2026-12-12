// Create a skill (spec core/create-skill.md): the answers and the SKILL.md text, the parts that run anywhere. The site's
// /create-skill page builds the same text in the browser (site/create-skill-page.md), and `node/skill-draft.ts` adds the
// format reader, the security read and the save on top. Nothing here imports Node, measures the computer or uses the
// network.

import { GITHUB_REPO, PRODUCT_REPO } from './github-repo.ts'

/** The manager's own router skill (`node/context-controller.ts`): a skill of that name would be taken for it. */
export const MANAGER_ROUTER_NAME = 'specialist-roteador'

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
 * A text safe to show: control (but line feed and tab) and text direction characters as `?`, in the terminal, the app's
 * preview and the site's (R10).
 */
export const shownText = (s: string): string => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '?')
/**
 * The fixed steps to put a skill in the catalog, in order (R17): a public GitHub repository with the skill's folder, a
 * clear license, the "Suggest a project" form, and curation decides (`CONTRIBUTING.md`: 500 stars or more, or a new
 * Claude Code mod). The terminal and the site write each step in their own words.
 */
export const PUBLISH_STEPS = ['repository', 'license', 'suggest', 'curation'] as const

/**
 * The catalog's "Suggest a project" form (`.github/ISSUE_TEMPLATE/suggest-project.yml`) with the skill's name in the
 * title and its description as what it is for (R17). The person fills in the repository and sends it: nothing is sent
 * from here. A `repository` other than `owner/name` gives the product's.
 */
export function suggestProjectUrl(repository: string, skill: { name: string; description: string }): string {
  const repo = GITHUB_REPO.test(repository) ? repository : PRODUCT_REPO
  const q = new URLSearchParams({ template: 'suggest-project.yml', title: `Project · Projeto: ${skill.name.trim()}`, motivo: normalizeDescription(skill.description) })
  return `https://github.com/${repo}/issues/new?${q}`
}