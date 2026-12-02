// What the window does when the user clicks: calls the agent and updates the state.
import type { SaApi } from '../../../shared/api'
import type { Hardware, HwErro, OpenTarget, RequestOrigin, ScanState, Settings } from '../../../shared/types'
import { ErroAgente } from '../api/http'
import { translator } from '../i18n'
import { comAvisos as pedirSeLigado } from '../lib/avisos'
import { busyKeys, idleEntries, statusOf } from './derived'
import { listaFora, semAtendidos } from './request-actions'
import { type Filters, type Store, type View, toggled } from './store'


export function createActions(store: Store, api: SaApi) {
  const { get, set } = store
  const tr = () => translator(get().lang).t
  let toastSeq = 0

  /** Before starting a job (on a click): requests the permission for browser notifications, if enabled in the settings. */
  const comAvisos = () => pedirSeLigado(get().settings.notify)

  function toast(text: string) {
    const id = ++toastSeq
    set((s) => ({ toasts: [...s.toasts, { id, text }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 4200)
  }

  /** The call to the agent failed (dropped or errored): warns and carries on as if nothing came in (null), with no loose rejection. */
  const ouAviso = <T,>(p: Promise<T>): Promise<T | null> =>
    p.catch(() => {
      toast(tr()('err.action'))
      return null
    })

  async function loadDetails(key: string) {
    if (get().details[key] !== undefined) return
    set((s) => ({ details: { ...s.details, [key]: null } }))
    try {
      const d = await api.details(key)
      set((s) => ({ details: { ...s.details, [key]: { tokens: d?.tokens ?? null } } }))
    } catch {
      set((s) => ({ details: { ...s.details, [key]: { tokens: null } } })) // no details: stays without a number, not "carregando"
    }
  }

  /** pedido: the plan is the one of the pending request of the agent (closing the plan discards it). */
  async function openPlan(ids: string[], from: RequestOrigin, pedido = false) {
    const pedidos = [...new Set(ids)]
    const known = pedidos.filter((id) => get().byId[id])
    // Link from the site, the terminal or the connector with an id outside the catalog (or an invalid code): warns instead of vanishing.
    const fora = pedidos.filter((id) => !get().byId[id])
    if (fora.length) toast(tr()('err.unknownIds', listaFora(fora)))
    // The pending request that does not open (all outside) or whose plan fails has already warned: it leaves the agent, otherwise it comes back on every window.
    const descartar = () => void api.dismissRequest().catch(() => undefined)
    if (!known.length) {
      if (pedido) descartar()
      return
    }
    set({ modal: { type: 'plan', ids: known, from, plan: null, ...(pedido ? { pedido } : {}) } })
    // Still this plan? The user may have closed it with Esc, or another modal may have come in, while the agent was building it.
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
    // Without the window key the call comes back empty (403): nothing changed.
    if (!r) return
    set({ settings: r.settings, lang: r.lang, paths: r.paths || get().paths })
  }

  /** Opens a folder, file or link. If it did not work (the path does not exist), warns instead of doing nothing. */
  async function open(target: OpenTarget) {
    let ok: boolean | null
    try {
      ok = await api.open(target)
    } catch {
      // The call failed (agent down or with an error): it is not possible to say the path is gone.
      toast(tr()('err.action'))
      return
    }
    // null: without the window key, the confirm warning has already appeared.
    if (ok === false) toast(tr()('err.open'))
  }

  /** Asks the agent for the PC. Without an answer, the screen shows the reason with the previous reading (if any), instead of staying on "lendo". */
  async function lerHw(refresh: boolean, antes: Hardware | null) {
    const semResposta = (erro: HwErro): Hardware => ({ ...(antes || { pc: null, prereqs: {}, discoLivre: null }), erro })
    try {
      set({ hw: (await api.hw(refresh)) || semResposta({}) })
    } catch (e) {
      // The client message is a code ('sem-agente', 'interno'...): the screen translates it by the code of the call.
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
      // The call ended: the progress the thread sent along the way cannot leave the button stuck on "Lendo".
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
      // Canceling the plan, the bulk confirmation or the roll back one of the pending request discards it in the agent:
      // otherwise it comes back in the next window. A URL request is not the pending one and discards nothing.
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
    // A call that comes back without a job (null) is one the agent refused without the window key, or that had nothing to do:
    // the window does not say "Na fila" nor go to the Queue.
    async update(keys: string[]) {
      comAvisos()
      if (!(await ouAviso(api.update(keys)))) return
      toast(tr()('toast.queued'))
    },
    async updateAll() {
      comAvisos()
      const s = get()
      const job = await ouAviso(api.update(s.scan.entries.filter((e) => statusOf(s.scan, e) === 'atualizar' && e.can.update).map((e) => e.key)))
      if (!job) return
      set({ view: 'activity', drawer: null })
    },
    async toggle(key: string) {
      const s = get()
      const e = s.scan.entries.find((x) => x.key === key)
      if (!e || busyKeys(s.jobs, s.pending).has(key)) return
      comAvisos()
      set((st) => ({ pending: toggled(st.pending, key, true) }))
      const job = await ouAviso(api.toggle(key, e.enabled === false))
      // Without a job (or with an error), the item cannot stay busy waiting for an event that does not come.
      if (!job) set((st) => ({ pending: toggled(st.pending, key, false) }))
    },
    // The idle ones of the period the screen shows. Like the enable/disable of an item: skips the busy one and marks pending before
    // requesting, so a second click does not request the same item again.
    async disableIdle() {
      const s = get()
      const ocupados = busyKeys(s.jobs, s.pending)
      const alvos = idleEntries(s.scan.entries, s.usage?.[s.usageDays]).map((e) => e.key).filter((k) => !ocupados.has(k))
      if (!alvos.length) return
      comAvisos()
      set((st) => ({ pending: alvos.reduce((p, k) => toggled(p, k, true), st.pending) }))
      let feitas = 0
      let falhou = false
      for (const key of alvos) {
        let job = null
        try {
          job = await api.toggle(key, false)
        } catch {
          falhou = true
        }
        if (job) feitas++
        // Without a job, the item cannot stay busy waiting for an event that does not come.
        else set((st) => ({ pending: toggled(st.pending, key, false) }))
      }
      if (feitas) toast(tr()('toast.disabling'))
      if (falhou) toast(tr()('err.action'))
    },
    askRemove: (key: string) => set({ modal: { type: 'remove', key } }),
    async remove(key: string) {
      comAvisos()
      if (!(await ouAviso(api.remove(key)))) return
      set({ modal: null, drawer: null })
      toast(tr()('toast.queued'))
    },
    /** liAvisos: the check of the "li os avisos" box of the plan (the agent requires it when there is advanced use). */
    async confirmPlan(liAvisos = false) {
      const m = get().modal
      if (m?.type !== 'plan') return
      comAvisos()
      if (!(await ouAviso(api.install(m.ids, liAvisos)))) return
      // Closes only this plan: the new job may have already closed a plan of a replaced request, and the waiting request
      // may already be open in its place. The waiting one loses the items that became jobs.
      const atual = get().modal
      const aberto = atual?.type === 'plan' && atual.ids === m.ids
      set({ ...(aberto ? { modal: null } : {}), drawer: null, view: 'activity', nextRequest: semAtendidos(get().nextRequest, 'install', m.ids) })
    },
    async mark(id: string) {
      const registry = await ouAviso(api.mark(id, true))
      // Without the window key (or with an unknown id) the call comes back empty: nothing was marked.
      if (!registry) return
      set({ registry })
      toast(tr()('toast.marked'))
    },
    setJobOpen(id: string, open: boolean) {
      set((s) => ({ openJobs: toggled(s.openJobs, id, open), closedJobs: toggled(s.closedJobs, id, !open) }))
    },
    cancel: (id: string) => void ouAviso(api.cancel(id)),
    answer: (id: string, sha: string | null) => void ouAviso(api.answer(id, sha)),
    async clearJobs() {
      const jobs = await ouAviso(api.clearJobs())
      if (jobs) set({ jobs })
    },
    async copy(text: string) {
      await api.copy(text)
      toast(tr()('toast.copied'))
    },
    async webExport(key: string) {
      const r = await api.webExport(key)
      // Without the window key the call comes back empty: nothing was generated.
      if (!r) return
      if (r.ok) set({ web: (await api.webList()) || get().web, drawer: null, modal: { type: 'web', files: r.files, folder: r.folder } })
      else toast(r.code === 'grande' ? tr()('web.big', r.name || '') : tr()('web.noSkill'))
    },
    async webForget(key: string) {
      const web = await api.webForget(key)
      // Without the window key the call comes back empty: the list does not change and the screen must not lose what it shows.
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
    /** Fetches the tokens of these items without opening the drawer, one at a time (each plugin runs `claude plugin details`). */
    loadTokens: (() => {
      const fila: string[] = []
      let lendo = false
      return async (keys: string[]) => {
        for (const k of keys) if (get().details[k] === undefined && !fila.includes(k)) fila.push(k)
        if (lendo) return
        lendo = true
        try {
          for (let k = fila.shift(); k !== undefined; k = fila.shift()) await loadDetails(k)
        } finally {
          lendo = false
        }
      }
    })(),
  }
}
