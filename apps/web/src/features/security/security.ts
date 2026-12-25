// Security seal of each item: comes from the daily automatic check (m.security). The curation review overrides the check.
// "info" warnings are only good to know: they show as "bom saber" and never change the seal.
import { blockedNote, codeNotRead, isBlockedItem, sealMarks, securityLabel, type SecurityLabel } from '@specialist-agent/core/filters'
import { pinnedCommit } from '@specialist-agent/core/pinning'
import { readingTip } from '@specialist-agent/core/security-reading'
import type { SecurityFinding, SecurityCheck, Item, SecurityReview } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'
import { SECURITY_IDS } from '@/lib/i18n/security-ids'
import { hasKey } from '@/lib/i18n/texts'

export type SecurityLevel = 'ok' | 'warning' | 'risk'
const LEVELS: readonly SecurityLevel[] = ['ok', 'warning', 'risk']
const isLevel = (x: unknown): x is SecurityLevel => LEVELS.includes(x as SecurityLevel)

export const SECURITY_COLOR: Record<SecurityLevel, string> = { ok: 'var(--ok)', warning: 'var(--slow)', risk: 'var(--no)' }

function review(m: Item | undefined): (SecurityReview & { level: SecurityLevel }) | null {
  const r = m?.security?.reviewed
  return r && typeof r === 'object' && isLevel(r.level) ? (r as SecurityReview & { level: SecurityLevel }) : null
}

export function securityLevel(m: Item | undefined): SecurityLevel | '' {
  const s = m?.security
  if (!s || typeof s !== 'object') return ''
  const r = review(m)
  if (r) return r.level
  return isLevel(s.level) ? s.level : ''
}

export function securityDate(m: Item, T: Translator): string {
  const d = m.security?.checkedAt
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(d)) return ''
  return T.data(d)
}

/**
 * The summary says who set the level: the automatic analysis (`security.sum.<level>`) or, when the curation review changed
 * the level, the curation (`security.sum.rev.<level>`).
 */
export function summaryKey(m: Item | undefined): `security.sum.${SecurityLevel}` | `security.sum.rev.${SecurityLevel}` | '' {
  const k = securityLevel(m)
  if (!k) return ''
  const r = review(m)
  return r && r.level !== m?.security?.level ? `security.sum.rev.${k}` : `security.sum.${k}`
}

/** "Analisado em 2 de novembro de 2026. Revisado pela curadoria. Leitura parcial." */
export function securityTip(m: Item, T: Translator): string {
  const k = summaryKey(m)
  if (!k) return ''
  const d = securityDate(m, T)
  const reading = readingTip(m.security, T.lang)
  return T.t(k) + (d ? ' ' + T.t('security.when', { d }) : '') + (review(m) ? ' ' + T.t('security.reviewed') : '') + (reading ? ' ' + reading : '')
}

/** Curation blocked the item (security-phase-2 R13, the core rule): it does not go into the setup, the scripts or a one-click link. */
export const isBlocked = (m: Item | undefined): boolean => isBlockedItem(m)

/** "Bloqueado pela curadoria", with curation's note when there is one. Empty when the item is not blocked. */
export function blockedReason(m: Item, T: Translator): string {
  if (!isBlocked(m)) return ''
  const note = blockedNote(m, T.en ? 'en' : 'pt')
  return T.t('security.label.blocked') + (note ? `: ${note}` : '')
}

/** What the item's seal says: the level, and "Código não lido" when the code was not read (the core's rule, R3). */
export const sealOf = (m: Item) => sealMarks(m, securityLevel(m))

export const withRisk = (list: readonly Item[]) => list.filter((m) => securityLevel(m) === 'risk')

export type CheckStatus = 'ok' | 'no' | 'na'
/** "Oficial" without a seal is not a failure: it does not apply. */
export const checkStatus = (c: SecurityCheck): CheckStatus => (c.ok === true ? 'ok' : c.ok === false && c.id !== 'oficial' ? 'no' : 'na')

export function orderedChecks(m: Item): SecurityCheck[] {
  const byId = new Map((Array.isArray(m.security?.checks) ? m.security.checks : []).filter((c) => c && SECURITY_IDS.checks.includes(c.id as never)).map((c) => [c.id, c]))
  return SECURITY_IDS.checks.flatMap((id) => byId.get(id) ?? [])
}

export type FindingLevel = 'risk' | 'warning' | 'info'
export const findingLevel = (a: SecurityFinding): FindingLevel => (a.level === 'risk' ? 'risk' : a.level === 'info' ? 'info' : 'warning')

export function findingText(a: SecurityFinding, T: Translator): string {
  const specific = `security.f.${a.id}.${findingLevel(a)}`
  if (hasKey(specific)) return T.t(specific)
  const general = `security.f.${a.id}`
  return (SECURITY_IDS.findings as readonly string[]).includes(a.id) && hasKey(general) ? T.t(general) : T.t('security.f.outro', { x: a.id })
}

export function findings(m: Item): { strong: SecurityFinding[]; info: SecurityFinding[] } {
  const list = (Array.isArray(m.security?.findings) ? m.security.findings : []).filter((a) => a && typeof a.id === 'string')
  return { strong: list.filter((a) => a.level !== 'info'), info: list.filter((a) => a.level === 'info') }
}

export function reviewNote(m: Item, T: Translator): string {
  // A review that only blocks has no level, and its note is still curation's reason.
  const r = review(m) ?? (isBlockedItem(m) ? m.security!.reviewed! : null)
  if (!r) return ''
  return String(T.en && typeof r.noteEn === 'string' && r.noteEn.trim() ? r.noteEn : r.note || '').trim()
}

/**
 * The daily check does not cover the item: no seal, or no code read (`codeNotRead`) and no curation
 * review. The pack page shows "Não lido" instead of a seal (site/pack-page.md R3).
 */
export const notRead = (m: Item): boolean => !securityLevel(m) || (codeNotRead(m) && !review(m))

/** How many findings of each level the item has (site/pack-page.md R3). */
export function findingCounts(m: Item): Record<FindingLevel, number> {
  const counts: Record<FindingLevel, number> = { risk: 0, warning: 0, info: 0 }
  for (const a of Array.isArray(m.security?.findings) ? m.security.findings : []) if (a && typeof a.id === 'string') counts[findingLevel(a)]++
  return counts
}

export const shortCommit = (m: Item) => (typeof m.security?.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(m.security.commit) ? m.security.commit.slice(0, 7) : '')

type LabelInput = NonNullable<Parameters<typeof securityLabel>[0]>

/**
 * The label next to the summary (security-phase-2 R13), computed in the core as in the manager and the connector, from the
 * whole item, so a field the core starts to read counts here too (the site's `i` has looser types). `security.commit` makes it `pinned` here too: the site
 * scripts clone the analyzed commit (security-phase-2 R18, `site/scripts-and-zip.md` R27).
 */
export const labelOf = (m: Item): SecurityLabel | null =>
  // The site's `i` has looser types.
  securityLabel(m as unknown as LabelInput)

/** The analyzed commit the site scripts clone (`site/scripts-and-zip.md` R27), from the core's `pinnedCommit`. */
export const commitOf = (m: Item): string | null => pinnedCommit({ repo: m.repo, i: m.i as unknown as LabelInput['i'], security: m.security })
