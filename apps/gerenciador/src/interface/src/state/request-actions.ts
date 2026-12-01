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

/** Os ids fora do catálogo no aviso: até 5 nomes. */
export const listaFora = (fora: readonly string[]) => fora.slice(0, 5).join(', ') + (fora.length > 5 ? '...' : '')

export function createRequestActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  type OpenPlan = (ids: string[], from: RequestOrigin, pedido?: boolean) => unknown
  const t = () => translator(get().lang).t
  /** Como no plano: ids fora do catálogo viram um aviso em vez de sumir. Devolve se o modal abriu. */
  function openBulk(action: BulkAction, ids: string[], from: RequestOrigin, pedido = false) {
    const pedidos = [...new Set(ids)]
    const known = pedidos.filter((id) => get().byId[id])
    const fora = pedidos.filter((id) => !get().byId[id])
    if (fora.length) toast(t()('err.unknownIds', listaFora(fora)))
    if (known.length) set({ modal: { type: 'bulk', action, ids: known, from, ...(pedido ? { pedido } : {}) } })
    return known.length > 0
  }
  /**
   * Um pedido (do site, do terminal ou de uma chamada sem a chave da janela) abre a confirmação certa.
   * pedido: é o pedido pendente do agente, e não o da URL desta janela.
   */
  function openRequest(r: PlanRequest, openPlan: OpenPlan, pedido = false) {
    if (get().needWindow) return
    if (r.action !== 'rollback' && (!r.action || r.action === 'install')) return void openPlan(r.ids, r.from, pedido)
    let abriu = false
    if (r.action !== 'rollback') abriu = openBulk(r.action, r.ids, r.from, pedido)
    else if (r.ids[0] && get().scan.previous?.[r.ids[0]]) {
      set({ modal: { type: 'rollback', key: r.ids[0], ...(pedido ? { pedido } : {}) } })
      abriu = true
    } else toast(t()('rb.none'))
    // Pedido pendente que não abre nada já avisou: sai do agente, senão volta a cada janela nova.
    if (!abriu && pedido) void api.dismissRequest().catch(() => undefined)
  }
  return {
    openRequest,
    /** O pedido pendente do agente, no boot ou no evento. null: ele saiu (confirmado ou descartado em outra janela). */
    receiveRequest(r: PlanRequest | null, openPlan: OpenPlan) {
      const m = get().modal
      if (!r) {
        // O modal desse pedido fecha aqui também, e o que esperava sai: confirmar de novo criaria uma segunda tarefa.
        set({ nextRequest: null, ...(m && 'pedido' in m && m.pedido ? { modal: null } : {}) })
        return
      }
      if (get().needWindow) return
      if (m) {
        // Não troca o que a pessoa está vendo (um plano em revisão, com "li os avisos" marcado): o pedido novo espera
        // o modal fechar. O modal aberto deixa de ser o do pedido pendente, que agora é o novo.
        set({ nextRequest: r, modal: 'pedido' in m && m.pedido ? { ...m, pedido: false } : m })
        toast(translator(get().lang).t('req.waiting'))
        return
      }
      openRequest(r, openPlan, true)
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
