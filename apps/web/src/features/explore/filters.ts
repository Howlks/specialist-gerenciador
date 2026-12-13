// Site filters with the core package rule (the same as the manager): catalog entries, saved filter and license.
import { fromParams, itemEntries, packEntries, emptyFilter, toParams, type Facet, type Filter, type SortOrder } from '@specialist-agent/core/filters'
import { valueLabel } from '@specialist-agent/core/filter-texts'
import type { Catalog } from '@specialist-agent/core/types'
import { CATALOG } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'

/** Items and packs ready to filter (the catalog enters the site at build time). */
export const ITEM_ENTRIES = itemEntries(CATALOG as unknown as Catalog)
export const PACK_ENTRIES = packEntries(CATALOG as unknown as Catalog, ITEM_ENTRIES)

const OLD_ORDER: Record<string, SortOrder> = { stars: 'stars', contrib: 'contrib', updated: 'updated', newest: 'newest', name: 'name' }
const OLD_STEPS = { stars: [0, 500, 1000, 5000, 10000, 25000, 50000, 100000], contrib: [0, 5, 20, 50, 100, 300] }
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Filter saved in this browser: the current format (the same as the URL) or the previous one, converted. The search is never saved. */
export function fromSaved(raw: Record<string, unknown> | null): Filter {
  if (!raw) return emptyFilter()
  if (raw.v === 2 && typeof raw.p === 'string') return { ...fromParams(new URLSearchParams(raw.p)), q: '' }
  const f = emptyFilter()
  const groups: [string, keyof Filter['f']][] = [['env', 'env'], ['kind', 'kind'], ['cats', 'cat']]
  for (const [old, current] of groups) if (texts(raw[old]).length) f.f[current] = texts(raw[old])
  const step = (k: 'stars' | 'contrib') => OLD_STEPS[k][Math.round(Number(raw[k]) || 0)] || 0
  f.minStars = step('stars')
  f.contrib = step('contrib')
  f.funding = raw.funding === true
  f.days = raw.recent === true ? 90 : 0
  if (raw.perm === true) f.f.license = ['MIT', 'Apache-2.0']
  f.fits = raw.fits === true
  f.newProjects = raw.novos === true
  f.order = OLD_ORDER[String(raw.sort)] || 'relevance'
  // Goes through the URL to keep only valid values.
  return fromParams(toParams(f))
}

/** How the filter is saved: the same text as the URL, without the search. */
export const toSave = (f: Filter) => ({ v: 2, p: toParams({ ...f, q: '' }).toString() })

/** Name of a value on the screen: type, category and environment use the catalog's own names. */
export const facetValueLabel = (k: Facet, v: string, T: Translator) =>
  k === 'kind' ? T.kindL(v) : k === 'cat' ? T.catL(v) : k === 'env' ? T.envL(v, 'short') : valueLabel(k, v, T.lang)

/** Values the site never offers: it does not know installed versions, so only the manager reports `update`. */
export const SITE_HIDDEN_VALUES: Partial<Record<Facet, readonly string[]>> = { status: ['update'] }

/** The categories the catalog has: a link with another one (an old id, english-names R23) opens without it. */
const CATEGORIES: readonly string[] = Object.keys(CATALOG.categories)

/** What the site keeps from the link or the saved filter: the values it never offers and unknown categories are dropped. */
export function forSite(f: Filter): Filter {
  let groups: Filter['f'] | null = null
  const rules: [Facet, (v: string) => boolean][] = [
    ...(Object.entries(SITE_HIDDEN_VALUES) as [Facet, readonly string[]][]).map(([k, hidden]): [Facet, (v: string) => boolean] => [k, (v) => hidden.includes(v)]),
    ['cat', (v) => !CATEGORIES.includes(v)],
  ]
  for (const [k, gone] of rules) {
    const values = f.f[k]
    if (!values?.some(gone)) continue
    groups ??= { ...f.f }
    const kept = values.filter((v) => !gone(v))
    if (kept.length) groups[k] = kept
    else delete groups[k]
  }
  return groups ? { ...f, f: groups } : f
}

export type License = { t: string; k: 'perm' | 'copy' | 'none'; d: string }

export function license(l: string | null, T: Translator): License {
  if (l === 'MIT' || l === 'Apache-2.0') return { t: l, k: 'perm', d: T.t('lic.perm') }
  if (/GPL/.test(l || '')) return { t: String(l), k: 'copy', d: T.t('lic.copy') }
  return { t: T.t('lic.noneT'), k: 'none', d: T.t('lic.none') }
}
