// The recommended products (site/recommended.md): data/affiliates.json read at build time with the core's rule. A
// program with no id gives the product's plain address, never an affiliate link (R3).
import affiliatesData from '../../../../../data/affiliates.json'
import { readRecommendations, relatesTo, type Recommendation } from '@specialist-agent/core/affiliates'
import type { Item, Pack } from '@/lib/catalog'
import type { VerdictLevel } from '../my-pc/verdict'

export type { Recommendation }

export const { needs: NEEDS, products: PRODUCTS } = readRecommendations(affiliatesData)

/** At most this many products on an item or a pack (R7). */
export const RELATED_MAX = 3

/** The Amazon program is on: the footer and /support show the sentence it asks for (R9). */
export const amazonOn = (products: readonly Recommendation[] = PRODUCTS) => products.some((p) => p.affiliate && p.program === 'amazon-br')

/** The products a language shows: a store that sells only in Brazil stays out of the English screens (R6). */
export const inLanguage = (products: readonly Recommendation[], en: boolean) => products.filter((p) => !en || !p.ptOnly)

const runsBadly = (k: VerdictLevel) => k === 'no' || k === 'slow'

/** The product with its address for this item, when it has one (an Amazon search with the memory the item asks for). */
function forItem(p: Recommendation, item: Item): Recommendation {
  return p.itemUrl && item.req.r ? { ...p, url: p.itemUrl.replaceAll('{vram}', String(item.req.r)) } : p
}

/** The products that relate to an item, by name (R7). */
export const relatedToItem = (item: Item, k: VerdictLevel, products: readonly Recommendation[]): Recommendation[] =>
  products
    .filter((p) => relatesTo(p, item, runsBadly(k)))
    .slice(0, RELATED_MAX)
    .map((p) => forItem(p, item))

/** The products that relate to a pack: named by it, or related to an item of it that runs badly here (R7). */
export const relatedToPack = (pack: Pack, items: readonly { item: Item; k: VerdictLevel }[], products: readonly Recommendation[]): Recommendation[] =>
  products.filter((p) => p.packs.includes(pack.id) || items.some(({ item, k }) => p.when === 'wont-run' && relatesTo(p, item, runsBadly(k)))).slice(0, RELATED_MAX)
