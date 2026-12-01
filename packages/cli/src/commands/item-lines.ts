// Two lines per item in the listing: name, id, seals and a summary.
import { isAdvancedItem, isNew, kindLabel, whereShort } from '@specialist-agent/core/catalog'
import type { Catalog, CatalogItem } from '@specialist-agent/core/types'
import { c, fmtStars, say } from '../ui.ts'

export function itemLines(m: CatalogItem, cat: Catalog): void {
  const tags: string[] = []
  if (m.official) tags.push('oficial')
  if (m.house) tags.push('da casa')
  if (isNew(m, cat)) tags.push('novo')
  say(`  ${c.bold(m.name)}  ${c.dim(m.id)}${tags.length ? '  ' + c.cyan(tags.join(' · ')) : ''}${isAdvancedItem(m, cat.pacotes) ? '  ' + c.red('uso avançado') : ''}`)
  const kind = kindLabel(m, cat)
  const where = whereShort(m.env, cat)
  const facts = [kind, `★ ${fmtStars(m.gh.estrelas)}`, where !== kind ? where : ''].filter(Boolean).join(' · ')
  say(`    ${c.dim(facts)}${m.sub ? ' · ' + m.sub : ''}`)
}
