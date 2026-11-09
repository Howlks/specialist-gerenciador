// Pedidos de remover e desligar que chegam do site (links specialist-agent://), voltar versão e ignorar versão:
// a janela mostra o que vai mudar e só chama o agente depois do clique em confirmar.
import type { SaApi } from '../../../shared/api'
import type { Entry, RequestOrigin } from '../../../shared/types'
import type { Store } from './store'

export type BulkAction = 'remove' | 'disable'

/** O que está instalado neste computador e pode receber a ação, para os itens do catálogo pedidos. */
export function entriesForRequest(entries: readonly Entry[], ids: readonly string[], action: BulkAction): Entry[] {
  const wanted = new Set(ids)
  return entries.filter((e) => !!e.itemId && wanted.has(e.itemId) && (action === 'remove' ? e.can.remove : e.can.toggle && e.enabled !== false))
}

export function createRequestActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  return {
    openBulk(action: BulkAction, ids: string[], from: RequestOrigin) {
      const known = [...new Set(ids)].filter((id) => get().byId[id])
      if (known.length) set({ modal: { type: 'bulk', action, ids: known, from } })
    },
    askRollback: (key: string) => set({ modal: { type: 'rollback', key } }),
    async confirmRollback(done: string) {
      const m = get().modal
      if (m?.type !== 'rollback') return
      set({ modal: null, drawer: null })
      await api.rollback(m.key)
      toast(done)
      set({ view: 'activity' })
    },
    /** Ignora a versão nova (ou, com null, volta a avisar). */
    async ignoreVersion(key: string, version: string | null, done: string) {
      const scan = await api.ignoreVersion(key, version)
      set((s) => ({ scan: { ...scan, lastCheck: scan.lastCheck || s.scan.lastCheck } }))
      if (done) toast(done)
    },
    async confirmBulk(done: string) {
      const m = get().modal
      if (m?.type !== 'bulk') return
      const list = entriesForRequest(get().scan.entries, m.ids, m.action)
      set({ modal: null, drawer: null })
      for (const e of list) {
        if (m.action === 'remove') await api.remove(e.key)
        else await api.toggle(e.key, false)
      }
      toast(done)
      set({ view: 'activity' })
    },
  }
}
