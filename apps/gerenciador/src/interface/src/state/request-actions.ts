// Pedidos de remover e desligar que chegam do site (links specialist-agent://), voltar versão e ignorar versão:
// a janela mostra o que vai mudar e só chama o agente depois do clique em confirmar.
import type { SaApi } from '../../../shared/api'
import type { Entry, Job, PlanRequest, RequestAction, RequestOrigin } from '../../../shared/types'
import { translator } from '../i18n'
import { comAvisos } from '../lib/avisos'
import type { Store, UiState } from './store'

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

type Alvo = { acao: RequestAction; ids: readonly string[] }
const alvoDoPedido = (r: PlanRequest): Alvo => ({ acao: r.action || 'install', ids: r.ids })
/** A ação e os itens de um modal que pode vir de pedido (plano, lote, voltar versão); null nos outros. */
function alvoDoModal(m: NonNullable<UiState['modal']>): Alvo | null {
  if (m.type === 'plan') return { acao: 'install', ids: m.ids }
  if (m.type === 'bulk') return { acao: m.action, ids: m.ids }
  if (m.type === 'rollback') return { acao: 'rollback', ids: [m.key] }
  return null
}
/** r pede a mesma ação e só itens de a: é o mesmo pedido de novo, ou o resto dele depois de parte atendida. */
const dentro = (r: PlanRequest, a: Alvo) => (r.action || 'install') === a.acao && r.ids.every((id) => a.ids.includes(id))

/**
 * O pedido que espera, sem os itens que esta janela acabou de confirmar (como o agente faz no pendente): ao fechar o
 * modal, ele não reabre o que já virou tarefa.
 */
export function semAtendidos(n: PlanRequest | null, acao: RequestAction, ids: readonly string[]): PlanRequest | null {
  if (!n || (n.action || 'install') !== acao) return n
  const resto = n.ids.filter((id) => !ids.includes(id))
  return resto.length === n.ids.length ? n : resto.length ? { ...n, ids: resto } : null
}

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
        const doPendente = 'pedido' in m && !!m.pedido
        const alvo = doPendente ? alvoDoModal(m) : null
        // O mesmo pedido de novo (mesma ação, mesmos itens): o modal aberto continua sendo o dele.
        if (alvo && dentro(r, alvo) && alvo.ids.every((id) => r.ids.includes(id))) return void set({ nextRequest: null })
        // Não troca o que a pessoa está vendo (um plano em revisão, com "li os avisos" marcado): o pedido novo espera
        // o modal fechar. O modal aberto deixa de ser o do pedido pendente, que agora é o novo.
        const n = get().nextRequest
        const antes = alvo || (n && alvoDoPedido(n))
        set({ nextRequest: r, modal: doPendente ? { ...m, pedido: false } : m })
        // O resto de um pedido que outra janela atendeu em parte não é pedido novo: espera sem aviso.
        if (!antes || !dentro(r, antes)) toast(translator(get().lang).t('req.waiting'))
        return
      }
      openRequest(r, openPlan, true)
    },
    /**
     * Tarefa nova, desta ou de outra janela: o modal de um pedido que outro substituiu (pedido false) e que ela atende
     * fecha, para ninguém confirmar duas vezes. O modal do pendente fecha com o evento `request` (o resto ou o null).
     */
    jobAdded(j: Job) {
      const m = get().modal
      if (!m || !('pedido' in m) || m.pedido !== false) return
      const alvo = alvoDoModal(m)
      if (!alvo || alvo.acao !== j.kind) return
      // Instalar tem ids do catálogo nos alvos; voltar versão, a chave, como o modal; o resto, chaves do que está instalado.
      const itens = j.kind === 'install' || j.kind === 'rollback' ? j.targets : j.targets.map((k) => get().scan.entries.find((e) => e.key === k)?.itemId)
      if (alvo.ids.some((id) => itens.includes(id))) set({ modal: null })
    },
    async askNewWindow() {
      await api.pedirJanela?.()
    },
    openBulk,
    askRollback: (key: string) => set({ modal: { type: 'rollback', key } }),
    async confirmRollback(done: string) {
      const m = get().modal
      if (m?.type !== 'rollback') return
      // No clique, antes do primeiro await: o navegador só pergunta no gesto da pessoa.
      comAvisos(get().settings.notify)
      set({ modal: null, drawer: null, nextRequest: semAtendidos(get().nextRequest, 'rollback', [m.key]) })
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
      comAvisos(get().settings.notify)
      const list = entriesForRequest(get().scan.entries, m.ids, m.action)
      const feitos = list.map((e) => e.itemId!)
      set({ modal: null, drawer: null, nextRequest: semAtendidos(get().nextRequest, m.action, feitos) })
      // Confirmar o lote do pedido pendente o encerra, com o que não está instalado ali: sem isso, o agente tiraria item a
      // item e mandaria o resto, que reabriria aqui entre uma tarefa e outra.
      if (m.pedido) await api.dismissRequest().catch(() => undefined)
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
