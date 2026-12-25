// Warnings before installing: the calculation belongs to the core (planNotices, in the agent); here only the text in the window language goes in.
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import type { Plan } from '../../../../shared/types'
import type { Translate } from '../../i18n'

export function planWarnings(plan: Plan, byId: Record<string, CatalogItem>, cat: Catalog, tx: (m: CatalogItem, field: 'name' | 'note') => string, t: Translate): string[] {
  const names = (ids: string[]) => ids.map((id) => (byId[id] ? tx(byId[id], 'name') : id)).join(', ')
  return (plan.warnings || []).map((w) => {
    const l = names(w.ids)
    switch (w.k) {
      case 'risk':
        return t('w.risk', l)
      case 'no':
        return t('w.no', l)
      case 'slow':
        return t('w.slow', l)
      case 'none':
        return t('w.none', l)
      case 'models':
        return t('w.models', l)
      case 'new':
        return t('w.new', l, cat.starThreshold ?? 500)
      case 'torch':
        return t('w.torch', plan.torch === 'cuda')
      case 'private':
        return t('w.private', l)
      case 'newest':
        return t('w.newest', l)
      case 'updates':
        return w.ids.map((id) => (byId[id] ? `${tx(byId[id], 'name')}: ${tx(byId[id], 'note')}` : id)).join(' ')
    }
  })
}
