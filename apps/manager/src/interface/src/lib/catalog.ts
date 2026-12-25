// Catalog texts in the window language and the colors of each type.
import type { Catalog, CatalogItem, CatalogLabels, Pack, SecurityLevel } from '../../../shared/catalog'
import { advancedPacksForPlan as coreAdvancedPacksForPlan, securityLevel as coreSecurityLevel } from '@specialist-agent/core/catalog'
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { SITE_ORIGIN } from '../../../shared/site'
import type { Lang } from '../../../shared/types'

type TextField = 'name' | 'sub' | 'what' | 'run' | 'note' | 'risk' | 'network'
type PackField = 'name' | 'goal' | 'pitch' | 'risk'
type LabelGroup = Exclude<keyof CatalogLabels, 'prerequisiteInfo'>

const KIND_COLOR: Record<string, string> = { plugin: '#2a5ec0', mod: '#c7570f', skill: '#2b7a4b', agent: '#b0386f', mcp: '#7344bd', rule: '#a8452f', app: '#86670e', cli: '#0e8281', lib: '#6d747c' }
export const kindColor = (k: string) => KIND_COLOR[k] || '#878d94'

/** Advanced use (item or pack): the risk warning appears before installing. */
export const isAdvanced = (x: { advanced?: unknown } | null | undefined): boolean => !!x && (x.advanced === 1 || x.advanced === true)

/** Advanced-use packs that apply to the item: the marked ones that contain it, when it is in no regular pack. */
export function advancedPacksOf(id: string, packs: readonly Pack[]): Pack[] {
  const containing = packs.filter((p) => p.mods.includes(id))
  return containing.length && containing.every(isAdvanced) ? containing : []
}

/** The plan calculation is a single one, in the core: the window and the agent use the same one. */
export const advancedPacksForPlan = (planned: readonly string[], active: readonly string[], packs: readonly Pack[]): Pack[] => coreAdvancedPacksForPlan(planned, active, packs) as Pack[]

/** Advanced-use item, by its own mark or by existing only in advanced-use packs. */
export const isAdvancedItem = (m: CatalogItem | null | undefined, packs: readonly Pack[]): boolean => !!m && (isAdvanced(m) || advancedPacksOf(m.id, packs).length > 0)

export function catalogText(cat: Catalog | null, lang: Lang) {
  const en = lang === 'en'
  const tx = (m: CatalogItem | null | undefined, f: TextField): string => (m ? (en && m.en?.[f]) || m[f] || '' : '')
  const ptx = (p: Pack, f: PackField): string => (en && p.en?.[f]) || p[f] || ''
  const lab = (group: LabelGroup, id: string): string => {
    const v = (en && cat?.en?.[group]?.[id]) || cat?.[group]?.[id]
    if (!v) return id
    return typeof v === 'string' ? v : v.name || id
  }
  return {
    lang,
    tx,
    ptx,
    lab,
    level: (l: string) => (en && cat?.en?.levels?.[l]) || cat?.levels?.[l] || l,
    preInfo: (id: string) => (en && cat?.en?.prerequisiteInfo?.[id]) || cat?.prerequisiteInfo?.[id] || '',
    envShort: (x: string) => (en && cat?.en?.environments?.[x]?.short) || cat?.environments?.[x]?.short || x,
    powers: (m: CatalogItem): string[] => (en && m.en?.powers) || m.powers || [],
  }
}

export type CatalogText = ReturnType<typeof catalogText>

/** Security level: the one reviewed by the curation outweighs the automatic one. */
export const securityLevel = (m: CatalogItem | null | undefined) => coreSecurityLevel(m) as SecurityLevel | null
/** Curation blocked the item (security-phase-2 R13, the core rule): its install button is disabled. */
export const isBlocked = (m: CatalogItem | null | undefined): boolean => isBlockedItem(m)
/** `label` ("Bloqueado pela curadoria") with curation's note in the window language. Empty when the item is not blocked. */
export function blockedReason(m: CatalogItem | null | undefined, label: string, lang: Lang): string {
  if (!isBlockedItem(m)) return ''
  const note = blockedNote(m, lang)
  return note ? `${label}: ${note}` : label
}

export const SECURITY_TONE = { ok: 'ok', warning: 'stale', risk: 'dead' } as const

/** "Novo" says a public project has few stars yet; a private item has none to count (core/private-catalog.md R14). */
export const isNewItem = (m: CatalogItem, cat: Catalog | null) => !isPrivate(m) && (m.gh?.stars || 0) < (cat?.starThreshold ?? 500)

export const siteUrl = (cat: Catalog | null) => cat?.site || SITE_ORIGIN

/**
 * The pack's cover on the site (site/pack-cover.md R8, packs-screen.md R18): the `cover` the data build chose (the pack's
 * own, otherwise its theme's), at SITE_ORIGIN, the only origin the window's content policy lets images come from. Any other
 * shape, or no `cover`, gives null: the card shows no cover.
 */
export const packCoverSrc = (p: Pick<Pack, 'cover'>): string | null => (typeof p.cover === 'string' && /^\/covers\/[a-z0-9-]+\.png$/.test(p.cover) ? SITE_ORIGIN + p.cover : null)
