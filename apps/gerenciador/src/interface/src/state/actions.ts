// O que a janela faz quando a pessoa clica: chama o agente e atualiza o estado.
import type { SaApi } from '../../../shared/api'
import type { OpenTarget, RequestOrigin, ScanState, Settings } from '../../../shared/types'
import { translator } from '../i18n'
import { pedirAvisos } from '../lib/avisos'
import { busyKeys, idleEntries, statusOf } from './derived'
import { type Filters, type Store, type View, toggled } from './store'

export type Actions = ReturnType<typeof createActions>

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

  async function openPlan(ids: string[], from: RequestOrigin) {
    const pedidos = [...new Set(ids)]
    const known = pedidos.filter((id) => get().byId[id])
    // Link do site, do terminal ou do conector com id fora do catálogo (ou código inválido): avisa em vez de sumir.
    const fora = pedidos.filter((id) => !get().byId[id])
    if (fora.length) toast(tr()('err.unknownIds', fora.slice(0, 5).join(', ') + (fora.length > 5 ? '...' : '')))
    if (!known.length) return
    set({ modal: { type: 'plan', ids: known, from, plan: null } })
    try {
      const plan = await api.plan(known)
      set({ modal: { type: 'plan', ids: known, from, plan } })
    } catch {
      set({ modal: null })
      toast(tr()('err.plan'))
    }
  }

  async function saveSettings(patch: Partial<Settings>) {
    const r = await api.settings(patch)
    set({ settings: r.settings, lang: r.lang, paths: r.paths || get().paths })
  }

  const open = (target: OpenTarget) => void api.open(target)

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
      if (view === 'usage' && !get().usage) api.usage(false).then((usage) => set({ usage }))
      if (view === 'pc' && !get().hw) api.hw(false).then((hw) => set({ hw }))
    },
    openEntry(key: string) {
      set({ drawer: { key } })
      void loadDetails(key)
    },
    openItem: (id: string) => set({ drawer: { id } }),
    closeDrawer: () => set({ drawer: null }),
    closeModal() {
      const m = get().modal
      if (m?.type === 'plan' && (m.from === 'site' || m.from === 'link')) void api.dismissRequest()
      set({ modal: null })
    },
    setFilter<K extends keyof Filters>(group: K, patch: Partial<Filters[K]>) {
      set((s) => ({ filters: { ...s.filters, [group]: { ...s.filters[group], ...patch } } }))
    },
    togglePreHelp: (id: string) => set((s) => ({ preHelp: toggled(s.preHelp, id) })),
    setUsageDays: (usageDays: 7 | 30 | 90) => set({ usageDays }),
    refreshUsage() {
      set((s) => ({ progress: { ...s.progress, usage: { kind: 'usage', done: 0, total: 1 } } }))
      api.usage(true).then((usage) => set((s) => ({ usage, progress: { ...s.progress, usage: null } })))
    },
    check() {
      set((s) => ({ scan: { ...s.scan, checking: true } }))
      api.check().then(applyScan, () => {
        set((s) => ({ scan: { ...s.scan, checking: false } }))
        toast(tr()('err.check'))
      })
    },
    async update(keys: string[]) {
      comAvisos()
      await api.update(keys)
      toast(tr()('toast.queued'))
    },
    async updateAll() {
      comAvisos()
      const s = get()
      await api.update(s.scan.entries.filter((e) => statusOf(s.scan, e) === 'atualizar' && e.can.update).map((e) => e.key))
      set({ view: 'activity', drawer: null })
    },
    async toggle(key: string) {
      const s = get()
      const e = s.scan.entries.find((x) => x.key === key)
      if (!e || busyKeys(s.jobs, s.pending).has(key)) return
      set((st) => ({ pending: toggled(st.pending, key, true) }))
      await api.toggle(key, e.enabled === false)
    },
    async disableIdle() {
      const s = get()
      for (const e of idleEntries(s.scan.entries, s.usage?.[30])) await api.toggle(e.key, false)
      toast(tr()('toast.disabling'))
    },
    askRemove: (key: string) => set({ modal: { type: 'remove', key } }),
    async remove(key: string) {
      set({ modal: null, drawer: null })
      await api.remove(key)
      toast(tr()('toast.queued'))
    },
    async confirmPlan() {
      const m = get().modal
      if (m?.type !== 'plan') return
      set({ modal: null, drawer: null })
      comAvisos()
      await api.install(m.ids)
      set({ view: 'activity' })
    },
    async mark(id: string) {
      const registry = await api.mark(id, true)
      if (registry) set({ registry })
      toast(tr()('toast.marked'))
    },
    setJobOpen(id: string, open: boolean) {
      set((s) => ({ openJobs: toggled(s.openJobs, id, open), closedJobs: toggled(s.closedJobs, id, !open) }))
    },
    cancel: (id: string) => void api.cancel(id),
    answer: (id: string, sha: string | null) => void api.answer(id, sha),
    async clearJobs() {
      set({ jobs: await api.clearJobs() })
    },
    async copy(text: string) {
      await api.copy(text)
      toast(tr()('toast.copied'))
    },
    async webExport(key: string) {
      const r = await api.webExport(key)
      if (r.ok) set({ web: await api.webList(), drawer: null, modal: { type: 'web', files: r.files, folder: r.folder } })
      else toast(r.code === 'grande' ? tr()('web.big', r.name || '') : tr()('web.noSkill'))
    },
    async webForget(key: string) {
      set({ web: await api.webForget(key) })
      toast(tr()('web.forgotten'))
    },
    async refreshHw() {
      set({ hw: null })
      set({ hw: await api.hw(true) })
    },
    seeFits() {
      set((s) => ({ view: 'discover', filters: { ...s.filters, discover: { ...s.filters.discover, fits: true } } }))
    },
    async pickBase() {
      const p = await api.pickFolder()
      if (p) await saveSettings({ base: p })
    },
  }
}
