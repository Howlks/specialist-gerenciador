// Avisos antes de instalar: não roda no PC, no limite, baixa modelos grandes, projeto novo.
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import type { Plan } from '../../../../shared/types'
import type { Translate } from '../../i18n'
import { isNewItem } from '../../lib/catalog'
import type { Verdict } from '../../lib/verdict'

export function planWarnings(plan: Plan, byId: Record<string, CatalogItem>, cat: Catalog, judge: (m: CatalogItem) => Verdict, name: (m: CatalogItem) => string, t: Translate): string[] {
  const items = plan.items.filter((i) => i.status !== 'skip').map((i) => byId[i.id]).filter((m): m is CatalogItem => !!m)
  const names = (list: CatalogItem[]) => list.map(name).join(', ')
  const w: string[] = []
  const no = items.filter((m) => judge(m).k === 'no')
  const slow = items.filter((m) => judge(m).k === 'slow')
  const models = items.filter((m) => m.models)
  const fresh = items.filter((m) => isNewItem(m, cat))
  if (no.length) w.push(t('w.no', names(no)))
  if (slow.length) w.push(t('w.slow', names(slow)))
  if (models.length) w.push(t('w.models', names(models)))
  if (fresh.length) w.push(t('w.new', names(fresh)))
  return w
}
