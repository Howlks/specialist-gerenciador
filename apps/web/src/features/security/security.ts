// Security seal of each item: comes from the daily automatic check (m.seg). The curation review overrides the check.
// "info" warnings are only good to know: they show as "bom saber" and never change the seal.
import { blockedNote, isBlockedItem, securityLabel, type SecurityLabel } from '@specialist-agent/core/filters'
import { pinnedCommit } from '@specialist-agent/core/pinning'
import type { SecurityFinding, SecurityCheck, Item, SecurityReview } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'
import { SECURITY_IDS } from '@/lib/i18n/security-ids'
import { hasKey } from '@/lib/i18n/texts'

export type SecurityLevel = 'ok' | 'atencao' | 'risco'
const LEVELS: readonly SecurityLevel[] = ['ok', 'atencao', 'risco']
const isLevel = (x: unknown): x is SecurityLevel => LEVELS.includes(x as SecurityLevel)

export const SECURITY_COLOR: Record<SecurityLevel, string> = { ok: 'var(--ok)', atencao: 'var(--slow)', risco: 'var(--no)' }

function review(m: Item | undefined): (SecurityReview & { nivel: SecurityLevel }) | null {
  const r = m?.seg?.revisado
  return r && typeof r === 'object' && isLevel(r.nivel) ? (r as SecurityReview & { nivel: SecurityLevel }) : null
}

export function securityLevel(m: Item | undefined): SecurityLevel | '' {
  const s = m?.seg
  if (!s || typeof s !== 'object') return ''
  const r = review(m)
  if (r) return r.nivel
  return isLevel(s.nivel) ? s.nivel : ''
}

export function securityDate(m: Item, T: Translator): string {
  const d = m.seg?.verificadoEm
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(d)) return ''
  return T.data(d)
}

/**
 * The summary says who set the level: the automatic analysis (`seg.sum.<nivel>`) or, when the curation review changed
 * the level, the curation (`seg.sum.rev.<nivel>`).
 */
export function summaryKey(m: Item | undefined): `seg.sum.${SecurityLevel}` | `seg.sum.rev.${SecurityLevel}` | '' {
  const k = securityLevel(m)
  if (!k) return ''
  const r = review(m)
  return r && r.nivel !== m?.seg?.nivel ? `seg.sum.rev.${k}` : `seg.sum.${k}`
}

/** "Analisado em 2 de novembro de 2026. Revisado pela curadoria." */
export function securityTip(m: Item, T: Translator): string {
  const k = summaryKey(m)
  if (!k) return ''
  const d = securityDate(m, T)
  return T.t(k) + (d ? ' ' + T.t('seg.when', { d }) : '') + (review(m) ? ' ' + T.t('seg.reviewed') : '')
}

/** Curation blocked the item (security-phase-2 R13, the core rule): it does not go into the setup, the scripts or a one-click link. */
export const isBlocked = (m: Item | undefined): boolean => isBlockedItem(m)

/** "Bloqueado pela curadoria", with curation's note when there is one. Empty when the item is not blocked. */
export function blockedReason(m: Item, T: Translator): string {
  if (!isBlocked(m)) return ''
  const note = blockedNote(m, T.en ? 'en' : 'pt')
  return T.t('seg.label.bloqueado') + (note ? `: ${note}` : '')
}

export const withRisk = (list: readonly Item[]) => list.filter((m) => securityLevel(m) === 'risco')

export type CheckStatus = 'ok' | 'no' | 'na'
/** "Oficial" without a seal is not a failure: it does not apply. */
export const checkStatus = (c: SecurityCheck): CheckStatus => (c.ok === true ? 'ok' : c.ok === false && c.id !== 'oficial' ? 'no' : 'na')

export function orderedChecks(m: Item): SecurityCheck[] {
  const byId = new Map((Array.isArray(m.seg?.checks) ? m.seg.checks : []).filter((c) => c && SECURITY_IDS.checks.includes(c.id as never)).map((c) => [c.id, c]))
  return SECURITY_IDS.checks.flatMap((id) => byId.get(id) ?? [])
}

export type FindingLevel = 'risco' | 'atencao' | 'info'
export const findingLevel = (a: SecurityFinding): FindingLevel => (a.nivel === 'risco' ? 'risco' : a.nivel === 'info' ? 'info' : 'atencao')

export function findingText(a: SecurityFinding, T: Translator): string {
  const specific = `seg.f.${a.id}.${findingLevel(a)}`
  if (hasKey(specific)) return T.t(specific)
  const general = `seg.f.${a.id}`
  return (SECURITY_IDS.findings as readonly string[]).includes(a.id) && hasKey(general) ? T.t(general) : T.t('seg.f.outro', { x: a.id })
}

export function findings(m: Item): { strong: SecurityFinding[]; info: SecurityFinding[] } {
  const list = (Array.isArray(m.seg?.achados) ? m.seg.achados : []).filter((a) => a && typeof a.id === 'string')
  return { strong: list.filter((a) => a.nivel !== 'info'), info: list.filter((a) => a.nivel === 'info') }
}

export function reviewNote(m: Item, T: Translator): string {
  // A review that only blocks has no level, and its note is still curation's reason.
  const r = review(m) ?? (isBlockedItem(m) ? m.seg!.revisado! : null)
  if (!r) return ''
  return String(T.en && typeof r.notaEn === 'string' && r.notaEn.trim() ? r.notaEn : r.nota || '').trim()
}

/**
 * The daily check does not cover the item: no seal, or no code read (`seg.leitura.cobertura` `nenhuma`) and no curation
 * review. The pack page shows "Não lido" instead of a seal (site/pack-page.md R3).
 */
export const notRead = (m: Item): boolean => !securityLevel(m) || (m.seg?.leitura?.cobertura === 'nenhuma' && !review(m))

/** How many findings of each level the item has (site/pack-page.md R3). */
export function findingCounts(m: Item): Record<FindingLevel, number> {
  const counts: Record<FindingLevel, number> = { risco: 0, atencao: 0, info: 0 }
  for (const a of Array.isArray(m.seg?.achados) ? m.seg.achados : []) if (a && typeof a.id === 'string') counts[findingLevel(a)]++
  return counts
}

export const shortCommit = (m: Item) => (typeof m.seg?.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(m.seg.commit) ? m.seg.commit.slice(0, 7) : '')

type LabelInput = NonNullable<Parameters<typeof securityLabel>[0]>

/**
 * The label next to the summary (security-phase-2 R13), computed in the core as in the manager and the connector, from the
 * fields it reads (`i`, `repo`, `seg`; the site's `i` has looser types). `seg.commit` makes it `fixado` here too: the site
 * scripts clone the analyzed commit (security-phase-2 R18, `site/scripts-and-zip.md` R27).
 */
export const labelOf = (m: Item): SecurityLabel | null =>
  securityLabel({ repo: m.repo, i: m.i as unknown as LabelInput['i'], seg: m.seg })

/** The analyzed commit the site scripts clone (`site/scripts-and-zip.md` R27), from the core's `pinnedCommit`. */
export const commitOf = (m: Item): string | null => pinnedCommit({ repo: m.repo, i: m.i as unknown as LabelInput['i'], seg: m.seg })
