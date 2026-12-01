// Avisos antes de instalar: a conta é do núcleo (planNotices, no agente); aqui só entra o texto no idioma da janela.
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import type { Plan } from '../../../../shared/types'
import type { Translate } from '../../i18n'

export function planWarnings(plan: Plan, byId: Record<string, CatalogItem>, cat: Catalog, name: (m: CatalogItem) => string, t: Translate): string[] {
  const names = (ids: string[]) => ids.map((id) => (byId[id] ? name(byId[id]) : id)).join(', ')
  return (plan.warnings || []).map((w) => {
    const l = names(w.ids)
    switch (w.k) {
      case 'risco':
        return t('w.risco', l)
      case 'no':
        return t('w.no', l)
      case 'slow':
        return t('w.slow', l)
      case 'none':
        return t('w.none', l)
      case 'models':
        return t('w.models', l)
      case 'new':
        return t('w.new', l, cat.limiteEstrelas ?? 500)
      case 'torch':
        return t('w.torch', plan.torch === 'cuda')
    }
  })
}
