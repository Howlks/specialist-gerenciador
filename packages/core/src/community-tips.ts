// Community tips: a short tip about a catalog item, sent as a GitHub issue (label "tip") and approved by curation
// (label "approved"). scripts/tips.mjs writes data/tips.json, the data build publishes catalog/tips.json (/tips.json),
// and the site and the window read it back here with one check (docs/specs/operations/community-tips.md R12).
// No node:* here: the site, the window and the agent all use it.
import { ID_RE as ID } from './catalog.ts'
import { GITHUB_LOGIN } from './community.ts'

/** What a tip is about. Only catalog items in this phase; profiles are a later phase (community-tips.md, Known failures). */
export type TipKind = 'item'

export interface CommunityTip {
  /** The issue number. */
  number: number
  about: { kind: TipKind; id: string }
  /** Plain text: never HTML, markdown or a link. */
  text: string
  /** The GitHub login of whoever sent it. */
  author: string
  /** https://github.com/<owner>/<repo>/issues/<n> */
  url: string
  /** YYYY-MM-DD, or empty when unknown. */
  createdAt: string
}

/** The public file published as /tips.json. */
export interface TipsFile {
  version: 1
  /** When the data build wrote the file (ISO 8601); empty for the built-in empty file. */
  generatedAt: string
  /** `community.tips === true` in data/config.json: off, no screen shows a tip block. */
  enabled: boolean
  /** "owner/repo" where the tips are sent; empty hides the send button. */
  repository: string
  tips: CommunityTip[]
}

export const TIP_MIN = 10
export const TIP_MAX = 400
/** At most this many tips per item: the newest (highest issue number). */
export const TIPS_PER_TARGET = 5

/** The file every screen falls back to: off and empty. */
export const EMPTY_TIPS: TipsFile = { version: 1, generatedAt: '', enabled: false, repository: '', tips: [] }

/** "owner/repo", as the forms' addresses need it. */
export const REPO = /^[\w.-]+\/[\w.-]+$/
const ISSUE_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/

/**
 * The tip text as it may be shown: control characters become a space, runs of spaces become one, ends trimmed. Empty
 * when it is "_No response_", shorter than 10 or longer than 400 characters, or has "://" (no link). Never truncated.
 */
export function cleanTipText(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const text = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim()
  const length = [...text].length
  if (text === '_No response_' || length < TIP_MIN || length > TIP_MAX || text.includes('://')) return ''
  return text
}

/** "item:<id>" from the form, any case, as `{ kind, id }` with the id in lowercase; null for anything else. */
export function parseAbout(raw: unknown): { kind: TipKind; id: string } | null {
  const m = /^\s*(item)\s*:\s*(\S+)\s*$/i.exec(typeof raw === 'string' ? raw : '')
  if (!m) return null
  const id = m[2]!.toLowerCase()
  return ID.test(id) ? { kind: 'item', id } : null
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/**
 * The tips that can be shown, newest first, at most 5 per item: an item that exists, a clean text, a GitHub login, an
 * issue address of github.com and a whole issue number. Anything else is dropped without an error.
 */
export function checkTips(list: unknown, itemExists: (id: string) => boolean = () => true): CommunityTip[] {
  const tips = (Array.isArray(list) ? list : []).flatMap((x): CommunityTip[] => {
    if (!isRecord(x)) return []
    const id = isRecord(x.about) && x.about.kind === 'item' && typeof x.about.id === 'string' && ID.test(x.about.id) ? x.about.id : ''
    const text = cleanTipText(x.text)
    const number = x.number
    if (!id || !itemExists(id) || !text) return []
    if (typeof number !== 'number' || !Number.isInteger(number) || number < 1) return []
    if (typeof x.author !== 'string' || !GITHUB_LOGIN.test(x.author)) return []
    if (typeof x.url !== 'string' || !ISSUE_URL.test(x.url)) return []
    const createdAt = typeof x.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.createdAt) ? x.createdAt : ''
    return [{ number, about: { kind: 'item', id }, text, author: x.author, url: x.url, createdAt }]
  })
  tips.sort((a, b) => b.number - a.number)
  const seen = new Map<string, number>()
  const numbers = new Set<number>()
  return tips.filter((t) => {
    const key = `${t.about.kind}:${t.about.id}`
    const n = seen.get(key) ?? 0
    if (n >= TIPS_PER_TARGET || numbers.has(t.number)) return false
    seen.set(key, n + 1)
    numbers.add(t.number)
    return true
  })
}

/**
 * Reads /tips.json (or catalog/tips.json) back. Never throws: a file that is not version 1 with a `tips` list gives
 * the empty file, off. With `enabled` false the list comes out empty.
 */
export function readTips(raw: unknown, { itemExists = () => true }: { itemExists?: (id: string) => boolean } = {}): TipsFile {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.tips)) return EMPTY_TIPS
  const enabled = raw.enabled === true
  const generatedAt = typeof raw.generatedAt === 'string' && !Number.isNaN(Date.parse(raw.generatedAt)) ? raw.generatedAt : ''
  const repository = typeof raw.repository === 'string' && REPO.test(raw.repository) ? raw.repository : ''
  return { version: 1, generatedAt, enabled, repository, tips: enabled ? checkTips(raw.tips, itemExists) : [] }
}

/** The tips about one item, newest first. */
export function tipsFor(file: Pick<TipsFile, 'tips'>, kind: TipKind, id: string): CommunityTip[] {
  return file.tips.filter((t) => t.about.kind === kind && t.about.id === id)
}

/**
 * The "Send a tip" form with "About" filled in: `https://github.com/<owner>/<repo>/issues/new?template=tip.yml&...`.
 * Empty when the repository is not "owner/repo", and then no button shows.
 */
export function sendTipUrl(repository: string, kind: TipKind, id: string): string {
  if (!REPO.test(String(repository)) || !ID.test(String(id))) return ''
  const q = new URLSearchParams({ template: 'tip.yml', title: 'Tip · Dica: ', about: `${kind}:${id}` })
  return `https://github.com/${repository}/issues/new?${q}`
}
