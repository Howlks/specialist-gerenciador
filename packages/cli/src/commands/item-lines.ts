// Two lines per item in the listing: name, id, seals and a summary.
import { isAdvancedItem, isNew, kindLabel, whereShort } from '@specialist-agent/core/catalog'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import type { Catalog, CatalogItem } from '@specialist-agent/core/types'
import { c, fmtStars, say } from '../ui.ts'
import { langOf, say as tx } from '../lang.ts'

export function itemLines(m: CatalogItem, cat: Catalog): void {
  const tags: string[] = []
  if (isPrivate(m)) tags.push(tx('privado', 'private'))
  if (m.official) tags.push(tx('oficial', 'official'))
  if (m.house) tags.push(tx('da casa', 'house'))
  if (isNew(m, cat)) tags.push(tx('novo', 'new'))
  say(`  ${c.bold(m.name)}  ${c.dim(m.id)}${tags.length ? '  ' + c.cyan(tags.join(' · ')) : ''}${isAdvancedItem(m, cat.packs) ? '  ' + c.red(tx('uso avançado', 'advanced use')) : ''}`)
  const kind = kindLabel(m, cat)
  const where = whereShort(m.env, cat, langOf())
  const facts = [kind, isPrivate(m) ? '' : `★ ${fmtStars(m.gh.stars)}`, where !== kind ? where : ''].filter(Boolean).join(' · ')
  say(`    ${c.dim(facts)}${m.sub ? ' · ' + m.sub : ''}`)
}
