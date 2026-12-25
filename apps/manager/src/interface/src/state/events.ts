// Events that arrive from the agent: state, jobs, progress, PC, usage, catalog and requests from the site and the terminal.
import type { SaApi } from '../../../shared/api'
import type { Job } from '../../../shared/types'
import { translator } from '../i18n'
import { notify } from '../lib/notify'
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
      const text = t(j.state === 'done' ? 'toast.done' : j.state === 'manual' ? 'toast.manual' : 'toast.error', j.title)
      actions.toast(text)
      if (get().settings.notify) notify('Specialist Agent', text)
    }
    // A hook or permission rule switched off or on: the tab reads again (hooks-and-permissions.md R9).
    if ((j.state === 'done' || j.state === 'error') && j.targets.some((k) => k.startsWith('setting:'))) void actions.loadHooks()
    // An item stored or brought back: the comparison on screen reads again (rules-and-overlap.md R9); the rules follow the new scan.
    if (j.state === 'done' && get().overlap && j.targets.some((k) => k.startsWith('library:'))) void actions.loadOverlap()
  }

  const offs = [
    // A new scan may come after an update: the "Na web" list compares the installed skills again (on-the-web.md R20).
    api.on('state', (scan) => {
      // A new Update Claude result that worked: the banner goes away and a short line names the version (claude-code-version.md R10).
      const before = get().scan.claudeCode?.result
      const after = scan.claudeCode?.result
      if (after?.kind === 'updated' && after.version && after.at !== before?.at) actions.toast(translator(get().lang).t('cc.updated', after.version))
      actions.applyScan(scan)
      actions.refreshWeb()
    }),
    api.on('job', onJob),
    // Another window cleared the queue: the list of the agent holds.
    api.on('jobs', (jobs) => set({ jobs })),
    // Usage reading that ended without a result: releases the button and replaces the "lendo" with the error.
    api.on('progress', (p) => set((s) => (p.kind === 'usage' && p.error ? { usageError: true, progress: { ...s.progress, usage: null } } : { progress: { ...s.progress, [p.kind]: p } }))),
    api.on('hw', (hw) => set({ hw })),
    api.on('usage', (usage) => {
      set((s) => ({ usage, progress: { ...s.progress, usage: null } }))
      // A new usage read may know other project folders: the hooks tab, once read, reads again (hooks-and-permissions.md R9).
      if (get().hooks) void actions.loadHooks()
    }),
    api.on('catalog', (catalog) => set({ catalog, byId: indexById(catalog) })),
    api.on('feed', (feed) => set({ feed: feed || {} })),
    api.on('community', (community) => community && set({ community })),
    api.on('tips', (tips) => tips && set({ tips })),
    api.on('request', (r) => actions.receiveRequest(r, actions.openPlan)),
    api.on('profileRequest', (r) => actions.receiveProfileRequest(r, actions.askProfile)),
    api.on('profileAnswered', (r) => actions.profileAnswered(r)),
    api.on('update', (update) => set({ update })),
    api.on('account', (account) => set({ account })),
  ]
  // Window back in focus: the agent syncs the account if the last sync is more than 2 minutes old.
  const onFocus = () => void api.accountFocus().catch(() => undefined)
  window.addEventListener('focus', onFocus)
  offs.push(() => window.removeEventListener('focus', onFocus))
  return () => offs.forEach((off) => off())
}
