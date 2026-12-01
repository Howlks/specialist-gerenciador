// Eventos que chegam do agente: estado, tarefas, progresso, PC, uso, catálogo e pedidos do site e do terminal.
import type { SaApi } from '../../../shared/api'
import type { Job } from '../../../shared/types'
import { translator } from '../i18n'
import { avisar } from '../lib/avisos'
import type { AllActions } from './context'
import { indexById, toggled, type Store } from './store'

export function connectEvents(store: Store, api: SaApi, actions: AllActions) {
  const { get, set } = store
  const toasted = new Set<string>()

  function onJob(j: Job) {
    const s = get()
    const i = s.jobs.findIndex((x) => x.id === j.id)
    const jobs = i >= 0 ? s.jobs.map((x) => (x.id === j.id ? j : x)) : [j, ...s.jobs]
    let pending = s.pending
    for (const k of j.targets) pending = toggled(pending, k, false)
    set({ jobs, pending, openJobs: j.state === 'waiting' ? toggled(s.openJobs, j.id, true) : s.openJobs })
    if (i < 0) actions.jobAdded(j)
    if ((j.state === 'done' || j.state === 'error' || j.state === 'manual') && i >= 0 && !toasted.has(j.id)) {
      toasted.add(j.id)
      const { t } = translator(get().lang)
      const texto = t(j.state === 'done' ? 'toast.done' : j.state === 'manual' ? 'toast.manual' : 'toast.error', j.title)
      actions.toast(texto)
      if (get().settings.notify) avisar('Specialist Agent', texto)
    }
  }

  const offs = [
    api.on('state', actions.applyScan),
    api.on('job', onJob),
    // Outra janela limpou a fila: a lista do agente vale.
    api.on('jobs', (jobs) => set({ jobs })),
    // Leitura do uso que acabou sem resultado: solta o botão e troca o "lendo" pelo erro.
    api.on('progress', (p) => set((s) => (p.kind === 'usage' && p.erro ? { usageErro: true, progress: { ...s.progress, usage: null } } : { progress: { ...s.progress, [p.kind]: p } }))),
    api.on('hw', (hw) => set({ hw })),
    api.on('usage', (usage) => set((s) => ({ usage, progress: { ...s.progress, usage: null } }))),
    api.on('catalog', (catalog) => set({ catalog, byId: indexById(catalog) })),
    api.on('feed', (feed) => set({ feed: feed || {} })),
    api.on('request', (r) => actions.receiveRequest(r, actions.openPlan)),
    api.on('update', (update) => set({ update })),
    api.on('account', (account) => set({ account })),
  ]
  // Janela de volta ao foco: o agente sincroniza a conta se a última sincronização tem mais de 2 minutos.
  const onFocus = () => void api.accountFocus().catch(() => undefined)
  window.addEventListener('focus', onFocus)
  offs.push(() => window.removeEventListener('focus', onFocus))
  return () => offs.forEach((off) => off())
}
