// "Ache o seu pack": the rule is in the core package (find-pack); here it gets the site's catalog,
// the item names in the chosen language, the verdict on this PC and the security seal.
import { findPack as findInCatalog, type FindResult } from '@specialist-agent/core/find-pack'
import { CATALOG, ITEMS, STAR_THRESHOLD, PACKS, type Item } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'
import { securityLevel } from '../security/security'
import type { VerdictLevel } from '../my-pc/verdict'

export type { FindResult }

export function findPack(goal: string, T: Translator, level: (m: Item) => VerdictLevel): FindResult {
  return findInCatalog(goal, {
    packs: PACKS,
    items: ITEMS,
    labels: { categories: CATALOG.categories, categoriesEn: CATALOG.en.categories, themes: CATALOG.themes, themesEn: CATALOG.en.themes },
    nameOf: (m) => T.name(m),
    verdictOf: level,
    risky: (m) => securityLevel(m) === 'risco',
    starThreshold: STAR_THRESHOLD,
  })
}
