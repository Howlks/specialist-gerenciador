// Pedidos de remover e desligar que chegam do site (links specialist-agent://), voltar versão e ignorar versão:
// a janela mostra o que vai mudar e só chama o agente depois do clique em confirmar.
import type { SaApi } from '../../../shared/api'
import type { Entry, PlanRequest, RequestOrigin } from '../../../shared/types'
import { translator } from '../i18n'
import type { Store } from './store'

export type BulkAction = 'remove' | 'disable' | 'enable' | 'update'

const PODE: Record<BulkAction, (e: Entry) => boolean> = {
  remove: (e) => e.can.remove,
  disable: (e) => e.can.toggle && e.enabled !== false,
  enable: (e) => e.can.toggle && e.enabled === false,
  update: (e) => e.can.update,
}

/** O que está instalado neste computador e pode receber a ação, para os itens do catálogo pedidos. */
export function entriesForRequest(entries: readonly Entry[], ids: readonly string[], action: BulkAction): Entry[] {
  const wanted = new Set(ids)
  return entries.filter((e) => !!e.itemId && wanted.has(e.itemId) && PODE[action](e))
}

export function createRequestActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  function openBulk(action: BulkAction, ids: string[], from: RequestOrigin) {
    const known = [...new Set(ids)].filter((id) => get().byId[id])
    if (known.length) set({ modal: { type: 'bulk', action, ids: known, from } })
  }
  return {
    /** Um pedido pendente (do site, do terminal ou de uma chamada sem a chave da janela) abre a confirmação certa. */
    openRequest(r: PlanRequest, openPlan: (ids: string[], from: RequestOrigin) => unknown) {
      if (get().needWindow) return
      if (r.action === 'rollback') {
        if (r.ids[0] && get().scan.previous?.[r.ids[0]]) set({ modal: { type: 'rollback', key: r.ids[0] } })
      } else if (r.action && r.action !== 'install') openBulk(r.action, r.ids, r.from)
      else void openPlan(r.ids, r.from)
    },
    async askNewWindow() {
      await api.pedirJanela?.()
    },
    openBulk,
    askRollback: (key: string) => set({ modal: { type: 'rollback', key } }),
    async confirmRollback(done: string) {
      const m = get().modal
      if (m?.type !== 'rollback') return
      set({ modal: null, drawer: null })
      // Sem tarefa (null: sem a chave da janela, sem passos ou sem versão anterior) ou com erro, nada entrou na fila.
      let job = null
      try {
        job = await api.rollback(m.key)
      } catch {
        toast(translator(get().lang).t('err.action'))
        return
      }
      if (!job) {
        // null sem a chave da janela já mostra a faixa; com a chave, é sem passos ou sem versão anterior: avisa.
        if (!get().needWindow) toast(translator(get().lang).t('err.action'))
        return
      }
      toast(done)
      set({ view: 'activity' })
    },
    /** Ignora a versão nova (ou, com null, volta a avisar). */
    async ignoreVersion(key: string, version: string | null, done: string) {
      // Erro do agente (não conseguiu gravar a escolha): avisa, e a situação fica como estava.
      const scan = await api.ignoreVersion(key, version).catch(() => toast(translator(get().lang).t('err.action')))
      // Sem a chave da janela a chamada volta vazia: nada mudou.
      if (!scan) return
      set((s) => ({ scan: { ...scan, lastCheck: scan.lastCheck || s.scan.lastCheck } }))
      if (done) toast(done)
    },
    async confirmBulk(done: string) {
      const m = get().modal
      if (m?.type !== 'bulk') return
      const list = entriesForRequest(get().scan.entries, m.ids, m.action)
      set({ modal: null, drawer: null })
      // Só conta o que virou tarefa: sem a chave da janela (null) ou com erro, nada entrou na fila.
      let feitas = 0
      let falhou = false
      try {
        if (m.action === 'update') feitas = (await api.update(list.map((e) => e.key))) ? 1 : 0
        else
          for (const e of list) {
            const job = m.action === 'remove' ? await api.remove(e.key) : await api.toggle(e.key, m.action === 'enable')
            if (job) feitas++
          }
      } catch {
        falhou = true
      }
      if (falhou) toast(translator(get().lang).t('err.action'))
      if (!feitas) return
      toast(done)
      set({ view: 'activity' })
    },
  }
}
