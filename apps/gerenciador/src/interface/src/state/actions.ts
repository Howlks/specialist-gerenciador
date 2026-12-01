// O que a janela faz quando a pessoa clica: chama o agente e atualiza o estado.
import type { SaApi } from '../../../shared/api'
import type { Hardware, HwErro, OpenTarget, RequestOrigin, ScanState, Settings } from '../../../shared/types'
import { ErroAgente } from '../api/http'
import { translator } from '../i18n'
import { pedirAvisos } from '../lib/avisos'
import { busyKeys, idleEntries, statusOf } from './derived'
import { listaFora, semAtendidos } from './request-actions'
import { type Filters, type Store, type View, toggled } from './store'


export function createActions(store: Store, api: SaApi) {
  const { get, set } = store
  const tr = () => translator(get().lang).t
  let toastSeq = 0

  /** Antes de começar uma tarefa (num clique): pede a permissão dos avisos do navegador, se ligados nos ajustes. */
  const comAvisos = () => {
    if (get().settings.notify) pedirAvisos()
  }

  function toast(text: string) {
    const id = ++toastSeq
    set((s) => ({ toasts: [...s.toasts, { id, text }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 4200)
  }

  async function loadDetails(key: string) {
    if (get().details[key] !== undefined) return
    set((s) => ({ details: { ...s.details, [key]: null } }))
    try {
      const d = await api.details(key)
      set((s) => ({ details: { ...s.details, [key]: d ? { tokens: d.tokens } : null } }))
    } catch {
      // sem detalhes: a gaveta mostra o que já sabe
    }
  }

  /** pedido: o plano é o do pedido pendente do agente (fechar o plano o descarta). */
  async function openPlan(ids: string[], from: RequestOrigin, pedido = false) {
    const pedidos = [...new Set(ids)]
    const known = pedidos.filter((id) => get().byId[id])
    // Link do site, do terminal ou do conector com id fora do catálogo (ou código inválido): avisa em vez de sumir.
    const fora = pedidos.filter((id) => !get().byId[id])
    if (fora.length) toast(tr()('err.unknownIds', listaFora(fora)))
    // O pedido pendente que não abre (todos fora) ou cujo plano falha já avisou: sai do agente, senão volta a cada janela.
    const descartar = () => void api.dismissRequest().catch(() => undefined)
    if (!known.length) {
      if (pedido) descartar()
      return
    }
    set({ modal: { type: 'plan', ids: known, from, plan: null, ...(pedido ? { pedido } : {}) } })
    // Ainda é este plano? A pessoa pode ter fechado com Esc, ou outro modal pode ter entrado, enquanto o agente montava.
    const aberto = () => {
      const m = get().modal
      return m?.type === 'plan' && m.ids === known ? m : null
    }
    try {
      const plan = await api.plan(known)
      const m = aberto()
      if (m) set({ modal: { ...m, plan } })
    } catch {
      const m = aberto()
      if (!m) return
      set({ modal: null })
      if (m.pedido) descartar()
      toast(tr()('err.plan'))
    }
  }

  async function saveSettings(patch: Partial<Settings>) {
    const r = await api.settings(patch)
    // Sem a chave da janela a chamada volta vazia (403): nada mudou.
    if (!r) return
    set({ settings: r.settings, lang: r.lang, paths: r.paths || get().paths })
  }

  /** Abre pasta, arquivo ou link. Se não deu (o caminho não existe), avisa em vez de não fazer nada. */
  async function open(target: OpenTarget) {
    let ok: boolean | null
    try {
      ok = await api.open(target)
    } catch {
      // A chamada falhou (agente fora ou com erro): não dá para dizer que o caminho sumiu.
      toast(tr()('err.action'))
      return
    }
    // null: sem a chave da janela, o aviso de confirmar já apareceu.
    if (ok === false) toast(tr()('err.open'))
  }

  /** Pede o PC ao agente. Sem resposta, a tela mostra o motivo com a leitura de antes (se havia), em vez de ficar em "lendo". */
  async function lerHw(refresh: boolean, antes: Hardware | null) {
    const semResposta = (erro: HwErro): Hardware => ({ ...(antes || { pc: null, prereqs: {}, discoLivre: null }), erro })
    try {
      set({ hw: (await api.hw(refresh)) || semResposta({}) })
    } catch (e) {
      // A mensagem do cliente é um código ('sem-agente', 'interno'...): a tela traduz pelo código da chamada.
      set({ hw: semResposta(e instanceof ErroAgente ? { chamada: e.codigo } : { motivo: String((e as Error)?.message || e) }) })
    }
  }

  function applyScan(scan: ScanState | null | undefined) {
    if (!scan) return
    set((s) => ({
      scan: { ...scan, lastCheck: scan.lastCheck || s.scan.lastCheck },
      progress: scan.checking ? s.progress : { ...s.progress, check: null },
    }))
  }

  return {
    toast,
    applyScan,
    openPlan,
    saveSettings,
    open,
    nav(view: View) {
      set({ view, drawer: null })
      // A chamada acabou: o progresso que a thread mandou no caminho não pode deixar o botão preso em "Lendo".
      if (view === 'usage' && !get().usage)
        api.usage(false).then(
          (usage) => set((s) => ({ usage: usage || s.usage, usageErro: !usage, progress: { ...s.progress, usage: null } })),
          () => set((s) => ({ usageErro: true, progress: { ...s.progress, usage: null } })),
        )
      if (view === 'pc' && !get().hw) void lerHw(false, null)
    },
    openEntry(key: string) {
      set({ drawer: { key } })
      void loadDetails(key)
    },
    openItem: (id: string) => set({ drawer: { id } }),
    closeDrawer: () => set({ drawer: null }),
    closeModal() {
      const m = get().modal
      // Cancelar o plano, a confirmação em lote ou a de voltar versão do pedido pendente o descarta no agente:
      // senão ele volta na próxima janela. Pedido da URL não é o pendente e não descarta nada.
      if (m && 'pedido' in m && m.pedido) void api.dismissRequest().catch(() => undefined)
      set({ modal: null })
    },
    setFilter<K extends keyof Filters>(group: K, patch: Partial<Filters[K]>) {
      set((s) => ({ filters: { ...s.filters, [group]: { ...s.filters[group], ...patch } } }))
    },
    togglePreHelp: (id: string) => set((s) => ({ preHelp: toggled(s.preHelp, id) })),
    setUsageDays: (usageDays: 7 | 30 | 90) => set({ usageDays }),
    refreshUsage() {
      set((s) => ({ usageErro: false, progress: { ...s.progress, usage: { kind: 'usage', done: 0, total: 1 } } }))
      api.usage(true).then(
        (usage) => set((s) => ({ usage: usage || s.usage, usageErro: !usage, progress: { ...s.progress, usage: null } })),
        () => set((s) => ({ usageErro: true, progress: { ...s.progress, usage: null } })),
      )
    },
    check() {
      set((s) => ({ scan: { ...s.scan, checking: true } }))
      api.check().then(applyScan, () => {
        set((s) => ({ scan: { ...s.scan, checking: false } }))
        toast(tr()('err.check'))
      })
    },
    // Chamada que volta sem tarefa (null) é a que o agente recusou sem a chave da janela, ou que não tinha o que fazer:
    // a janela não diz "Na fila" nem vai para a Fila.
    async update(keys: string[]) {
      comAvisos()
      if (!(await api.update(keys))) return
      toast(tr()('toast.queued'))
    },
    async updateAll() {
      comAvisos()
      const s = get()
      const job = await api.update(s.scan.entries.filter((e) => statusOf(s.scan, e) === 'atualizar' && e.can.update).map((e) => e.key))
      if (!job) return
      set({ view: 'activity', drawer: null })
    },
    async toggle(key: string) {
      const s = get()
      const e = s.scan.entries.find((x) => x.key === key)
      if (!e || busyKeys(s.jobs, s.pending).has(key)) return
      set((st) => ({ pending: toggled(st.pending, key, true) }))
      let job = null
      try {
        job = await api.toggle(key, e.enabled === false)
      } finally {
        // Sem tarefa, o item não pode ficar ocupado esperando um evento que não vem.
        if (!job) set((st) => ({ pending: toggled(st.pending, key, false) }))
      }
    },
    async disableIdle() {
      const s = get()
      let feitas = 0
      for (const e of idleEntries(s.scan.entries, s.usage?.[30])) if (await api.toggle(e.key, false)) feitas++
      if (feitas) toast(tr()('toast.disabling'))
    },
    askRemove: (key: string) => set({ modal: { type: 'remove', key } }),
    async remove(key: string) {
      if (!(await api.remove(key))) return
      set({ modal: null, drawer: null })
      toast(tr()('toast.queued'))
    },
    /** liAvisos: a marca da caixa "li os avisos" do plano (o agente a exige quando há uso avançado). */
    async confirmPlan(liAvisos = false) {
      const m = get().modal
      if (m?.type !== 'plan') return
      comAvisos()
      if (!(await api.install(m.ids, liAvisos))) return
      // Fecha só este plano: a tarefa nova pode já ter fechado um plano de pedido substituído, e o pedido que esperava
      // pode já estar aberto no lugar dele. O que esperava perde os itens que viraram tarefa.
      const atual = get().modal
      const aberto = atual?.type === 'plan' && atual.ids === m.ids
      set({ ...(aberto ? { modal: null } : {}), drawer: null, view: 'activity', nextRequest: semAtendidos(get().nextRequest, 'install', m.ids) })
    },
    async mark(id: string) {
      const registry = await api.mark(id, true)
      // Sem a chave da janela (ou id desconhecido) a chamada volta vazia: nada foi marcado.
      if (!registry) return
      set({ registry })
      toast(tr()('toast.marked'))
    },
    setJobOpen(id: string, open: boolean) {
      set((s) => ({ openJobs: toggled(s.openJobs, id, open), closedJobs: toggled(s.closedJobs, id, !open) }))
    },
    cancel: (id: string) => void api.cancel(id),
    answer: (id: string, sha: string | null) => void api.answer(id, sha),
    async clearJobs() {
      const jobs = await api.clearJobs()
      if (jobs) set({ jobs })
    },
    async copy(text: string) {
      await api.copy(text)
      toast(tr()('toast.copied'))
    },
    async webExport(key: string) {
      const r = await api.webExport(key)
      // Sem a chave da janela a chamada volta vazia: nada foi gerado.
      if (!r) return
      if (r.ok) set({ web: (await api.webList()) || get().web, drawer: null, modal: { type: 'web', files: r.files, folder: r.folder } })
      else toast(r.code === 'grande' ? tr()('web.big', r.name || '') : tr()('web.noSkill'))
    },
    async webForget(key: string) {
      const web = await api.webForget(key)
      // Sem a chave da janela a chamada volta vazia: a lista não muda e a tela não pode perder o que mostra.
      if (!web) return
      set({ web })
      toast(tr()('web.forgotten'))
    },
    async refreshHw() {
      const antes = get().hw
      set({ hw: null })
      await lerHw(true, antes)
    },
    seeFits() {
      set((s) => ({ view: 'discover', drawer: null, filters: { ...s.filters, discover: { ...s.filters.discover, cabe: true } } }))
    },
    async pickBase() {
      const p = await api.pickFolder()
      if (p) await saveSettings({ base: p })
    },
  }
}
