// What the window does when the user clicks: calls the agent and updates the state.
import type { SaApi, UrlSource } from '../../../shared/api'
import type { Ai, Hardware, HookView, HwError, InstallAi, OpenTarget, PermissionView, Plan, ProfileDraft, ProfileSaved, RequestOrigin, ScanState, Settings, StashedView } from '../../../shared/types'
import type { Limits } from '@specialist-agent/core/sandbox'
import { costsCache } from '@specialist-agent/core/cache-cost'
import { DISMISSED_LIMIT, type SystemTip, projectScopeCommand } from '@specialist-agent/core/system-tips'
import { AgentError } from '../api/http'
import { translator } from '../i18n'
import { CLAUDE_SKILLS_URL } from '../lib/claude-web'
import { fmtNum } from '../lib/format'
import { withNotify as requestIfEnabled } from '../lib/notify'
import { busyKeys, cacheKind, canUpdate, idleEntries, statusOf } from './derived'
import { asShown, failureText, outsideText, withoutHandled, terminalRequest } from './request-actions'
import { type Filters, type ProfileRequest, type Store, type View, toggled } from './store'


export function createActions(store: Store, api: SaApi) {
  const { get, set } = store
  const tr = () => translator(get().lang).t
  const webError = (r: { code: string; name?: string }) => (r.code === 'too-large' ? tr()('web.big', r.name || '') : tr()('web.noSkill'))
  let toastSeq = 0

  /** Before starting a job (on a click): requests the permission for browser notifications, if enabled in the settings. */
  const withNotify = () => requestIfEnabled(get().settings.notify)

  /** A long text (the policy's reasons) stays long enough to be read. */
  function toast(text: string) {
    const id = ++toastSeq
    set((s) => ({ toasts: [...s.toasts, { id, text }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), Math.max(4200, text.length * 60))
  }

  /** The call to the agent failed (dropped or errored): warns and carries on as if nothing came in (null), with no loose rejection. */
  const orWarning = <T,>(p: Promise<T>): Promise<T | null> =>
    p.catch((e: unknown) => {
      toast(failureText(e, get().lang))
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

  /** request: the plan is the one of the pending request of the agent (closing the plan discards it). */
  async function openPlan(ids: string[], from: RequestOrigin, request = false, source?: UrlSource) {
    const requests = [...new Set(ids)]
    const known = requests.filter((id) => get().byId[id])
    // Link from the site, the terminal or the connector with an id outside the catalog (or an invalid code): warns instead of vanishing.
    const outside = requests.filter((id) => !get().byId[id])
    if (outside.length) toast(outsideText(outside, get().catalog.newer, tr(), get().lang))
    // The pending request that does not open (all outside) or whose plan fails has already warned: it leaves the agent, otherwise it comes back on every window.
    const discard = () => void api.dismissRequest().catch(() => undefined)
    if (!known.length) {
      if (request) discard()
      return
    }
    // A rule has its own window, which shows the whole text (rules-and-overlap.md R12). The request ends here: closing it discards nothing.
    if (known.length === 1 && get().byId[known[0]!]!.i.t === 'rulefile') {
      if (request) discard()
      return set({ modal: { type: 'rule', task: { do: 'catalog', id: known[0]! } } })
    }
    // A click in this window goes to the AI picked last; a request (site, link, terminal, connector) names none, that is, Claude Code (R15).
    const ai: InstallAi = from === 'app' && !request && !source ? get().destination : 'claude'
    set({ modal: { type: 'plan', ids: known, from, plan: null, ai, ...(request ? { request } : {}), ...(source ? { source } : {}) } })
    // Still this plan? The user may have closed it with Esc, or another modal may have come in, while the agent was building it.
    const isOpen = () => {
      const m = get().modal
      return m?.type === 'plan' && m.ids === known ? m : null
    }
    try {
      // An AI that left the computer since it was picked: the plan goes back to Claude Code, and the box says so.
      const built = ai === 'claude' ? await api.plan(known) : await api.plan(known, ai).catch(() => api.plan(known))
      const goes = built.ai ?? 'claude'
      const m = isOpen()
      if (m) set({ modal: { ...m, plan: built, ai: goes }, ...(goes === ai ? {} : { destination: goes }) })
    } catch {
      const m = isOpen()
      if (!m) return
      set({ modal: null })
      if (m.request) discard()
      toast(tr()('err.plan'))
    }
  }

  /** "Instalar em": the same items planned again for another AI, with the plan on screen until the new one comes (R15). */
  async function planFor(ai: InstallAi) {
    const m = get().modal
    if (m?.type !== 'plan' || m.busy || (m.ai ?? 'claude') === ai) return
    set({ modal: { ...m, ai, busy: true } })
    const plan = await orWarning(api.plan(m.ids, ai))
    const now = get().modal
    if (now?.type !== 'plan' || now.ids !== m.ids) return
    // Not built: the plan on screen, and where it goes, stay as they were.
    set(plan ? { modal: { ...now, plan, ai, limits: null, busy: false }, destination: ai } : { modal: { ...now, ai: m.ai, busy: false } })
  }

  /** The same plan again: a rule of it that did not download gets another try (R25). */
  async function planAgain() {
    const m = get().modal
    if (m?.type !== 'plan' || m.busy) return
    set({ modal: { ...m, busy: true } })
    const plan = await orWarning(m.limits ? api.plan(m.ids, m.ai, m.limits) : api.plan(m.ids, m.ai))
    const now = get().modal
    if (now?.type === 'plan' && now.ids === m.ids) set({ modal: { ...now, ...(plan ? { plan } : {}), busy: false } })
  }

  let limitsTimer: ReturnType<typeof setTimeout> | undefined
  /** The limits of the connectors as they are typed: the button waits for the plan of the last ones (R24). */
  function planLimits(limits: Limits | null) {
    const m = get().modal
    if (m?.type !== 'plan') return
    set({ modal: { ...m, limits, busy: true } })
    clearTimeout(limitsTimer)
    limitsTimer = setTimeout(async () => {
      const plan = await orWarning(limits ? api.plan(m.ids, m.ai, limits) : api.plan(m.ids, m.ai))
      const now = get().modal
      if (now?.type !== 'plan' || now.ids !== m.ids || now.limits !== limits) return
      // Not built: the plan on screen is not the one of these limits, and the agent refuses it by its fingerprint.
      set({ modal: { ...now, ...(plan ? { plan } : {}), busy: false } })
    }, 400)
  }

  /** Saves and says whether it saved; throws when the agent refuses or does not answer (pickBase tells those apart). */
  async function saveSettings(patch: Partial<Settings>) {
    const r = await api.settings(patch)
    // Without the window key the call comes back empty (403): nothing changed.
    if (!r) return false
    set({ settings: r.settings, lang: r.lang, paths: r.paths || get().paths })
    return true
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
    if (ok === false) toast(tr()('url' in target ? 'err.action' : 'err.open'))
  }

  /** Asks the agent for the PC. Without an answer, the screen shows the reason with the previous reading (if any), instead of staying on "lendo". */
  async function readHw(refresh: boolean, before: Hardware | null) {
    const noResponse = (error: HwError): Hardware => ({ ...(before || { pc: null, prereqs: {}, freeDisk: null }), error })
    try {
      set({ hw: (await api.hw(refresh)) || noResponse({}) })
    } catch (e) {
      // The client message is a code ('no-agent', 'internal'...): the screen translates it by the code of the call.
      set({ hw: noResponse(e instanceof AgentError ? { call: e.code } : { reason: String((e as Error)?.message || e) }) })
    }
  }

  /** Asks the agent where these agents come from (usage.md R19). Without an answer the rows keep what they had. */
  async function loadAgentSources(names: string[]) {
    if (!names.length) return
    const list = await api.agentSources(names).catch(() => null)
    if (list) set((s) => ({ agentSources: { ...s.agentSources, ...Object.fromEntries(list.map((x) => [x.name, x])) } }))
  }

  /** Asks the agent for the hooks and permission rules (hooks-and-permissions.md R2, R9). Without an answer the tab keeps what it had and says so. */
  async function loadHooks() {
    try {
      set({ hooks: await api.hooksAndPermissions(), hooksError: false })
    } catch {
      set({ hooksError: true })
    }
  }

  /** Asks the agent for what each AI loads and the profiles (profiles-screen.md R2, R18). Without an answer the screen keeps what it had and says so. */
  async function loadProfiles() {
    try {
      set({ profiles: await api.profiles(), profilesError: false })
    } catch {
      set({ profilesError: true })
    }
  }

  /** The screen after a write of profiles.json: true, the reason it was refused, or null without the window key. */
  function saved(r: ProfileSaved | null): string | true | null {
    if (!r) return null
    if (r.ok) {
      set({ profiles: r.view, profilesError: false })
      return true
    }
    const t = tr()
    return r.code === 'unreadable' ? t('pf.unreadable', r.detail) : r.code === 'exists' ? t('pf.ed.idTaken') : r.code === 'active' ? t('pf.err.active', r.detail) : r.code === 'default' ? t('pf.err.default') : t('pf.err.failed', r.detail)
  }

  /** The cache warning of a change with no confirmation, as a toast; a failed read is no warning (cache-cost-warning.md R10). */
  async function warnCache() {
    const open = get().needWindow ? null : await api.sessions().catch(() => null)
    if (open?.count) toast(tr()('cache.warn', open.count, fmtNum(open.tokens, get().lang)))
  }

  const markOf = (key: string) => {
    const mark = get().scan.entries.find((x) => x.key === key)?.mark
    return mark ? { mark } : {}
  }

  /** Nothing came into the queue: when that connector or skill is not in the agent's list any more, says so and shows the list of now. */
  async function gone(key: string, mark?: string): Promise<null> {
    if (!mark) return null
    const scan = await api.scan().catch(() => null)
    if (!scan || scan.entries.some((x) => x.key === key && x.mark === mark)) return null
    toast(tr()('err.gone'))
    applyScan(scan)
    return null
  }

  async function toggle(key: string) {
    const s = get()
    const e = s.scan.entries.find((x) => x.key === key)
    if (!e || busyKeys(s.jobs, s.pending).has(key)) return
    withNotify()
    set((st) => ({ pending: toggled(st.pending, key, true) }))
    const job = await orWarning(api.toggle(key, e.enabled === false, ...asShown(e)).then((j) => j ?? gone(key, e.mark)))
    // Without a job (or with an error), the item cannot stay busy waiting for an event that does not come.
    if (!job) return set((st) => ({ pending: toggled(st.pending, key, false) }))
    // How many open sessions read everything again (cache-cost-warning.md R10): only for a change that was accepted.
    if (costsCache(e.ai || 'claude', [cacheKind(e)])) void warnCache()
  }

  async function remove(key: string) {
    withNotify()
    const e = get().scan.entries.find((x) => x.key === key)
    if (!(await orWarning(api.remove(key, ...asShown(e)).then((j) => j ?? gone(key, e?.mark))))) return
    set({ modal: null, drawer: null })
    toast(tr()('toast.queued'))
  }

  function applyScan(scan: ScanState | null | undefined) {
    if (!scan) return
    set((s) => ({
      scan: { ...scan, lastCheck: scan.lastCheck || s.scan.lastCheck },
      ...(scan.checking ? {} : { progress: { ...s.progress, check: null }, checkPanelHidden: false }), // check over: the next one shows its panel
    }))
  }

  return {
    toast,
    applyScan,
    openPlan,
    planFor,
    planAgain,
    planLimits,
    /** The items the screens show as missing are again the Claude Code ones. */
    installInClaude: () => set({ destination: 'claude' }),
    /** A switch or a choice on the screens: a call that fails warns instead of leaving the setting as it was in silence (settings.md R21). */
    saveSettings: (patch: Partial<Settings>) =>
      saveSettings(patch).catch(() => {
        toast(tr()('err.action'))
        return false
      }),
    open,
    nav(view: View) {
      set({ view, drawer: null })
      // The call ended: the progress the thread sent along the way cannot leave the button stuck on "Lendo".
      if ((view === 'usage' || view === 'tips') && !get().usage)
        api.usage(false).then(
          (usage) => set((s) => ({ usage: usage || s.usage, usageError: !usage, progress: { ...s.progress, usage: null } })),
          () => set((s) => ({ usageError: true, progress: { ...s.progress, usage: null } })),
        )
      if ((view === 'pc' || view === 'tips') && !get().hw) void readHw(false, null)
      // An installed skill may have changed since its upload: the screen shows it with "Mudou desde o envio".
      if (view === 'web') api.webList().then((web) => web && set({ web }), () => undefined)
    },
    openEntry(key: string) {
      set({ drawer: { key, ...markOf(key) } })
      void loadDetails(key)
    },
    openItem: (id: string) => set({ drawer: { id } }),
    closeDrawer: () => set({ drawer: null }),
    closeModal() {
      const m = get().modal
      // Canceling the plan, the bulk confirmation or the roll back one of the pending request discards it in the agent:
      // otherwise it comes back in the next window. A URL request is not the pending one and discards nothing.
      if (m && 'request' in m && m.request) void api.dismissRequest().catch(() => undefined)
      // A no to the terminal's profile request holds for the other windows too (core/profile-requests.md R6).
      const answered = m?.type === 'profile' && m.asked ? terminalRequest(m.target) : null
      if (answered) void api.dismissProfileRequest(answered).catch(() => undefined)
      set({ modal: null })
    },
    setFilter<K extends keyof Filters>(group: K, patch: Partial<Filters[K]>) {
      set((s) => ({ filters: { ...s.filters, [group]: { ...s.filters[group], ...patch } } }))
    },
    togglePreHelp: (id: string) => set((s) => ({ preHelp: toggled(s.preHelp, id) })),
    setUsageDays: (usageDays: 7 | 30 | 90) => set({ usageDays }),
    refreshUsage() {
      set((s) => ({ usageError: false, progress: { ...s.progress, usage: { kind: 'usage', done: 0, total: 1 } } }))
      api.usage(true).then(
        (usage) => set((s) => ({ usage: usage || s.usage, usageError: !usage, progress: { ...s.progress, usage: null } })),
        () => set((s) => ({ usageError: true, progress: { ...s.progress, usage: null } })),
      )
    },
    check() {
      set((s) => ({ scan: { ...s.scan, checking: true } }))
      api.check().then(applyScan, () => {
        set((s) => ({ scan: { ...s.scan, checking: false }, progress: { ...s.progress, check: null }, checkPanelHidden: false }))
        toast(tr()('err.check'))
      })
    },
    // A call that comes back without a job (null) is one the agent refused without the window key, or that had nothing to do:
    // the window does not say "Na fila" nor go to the Queue.
    async update(keys: string[]) {
      withNotify()
      if (!(await orWarning(api.update(keys)))) return
      toast(tr()('toast.queued'))
    },
    async updateAll() {
      withNotify()
      const s = get()
      // One refused item would stop all of them: canUpdate leaves them out.
      const list = s.scan.entries.filter((e) => statusOf(s.scan, e) === 'update' && canUpdate(s.scan, e))
      const job = await orWarning(api.update(list.map((e) => e.key)))
      if (!job) return
      set({ view: 'activity', drawer: null })
    },
    toggle,
    // The idle ones of the period the screen shows. Like the enable/disable of an item: skips the busy one and marks pending before
    // requesting, so a second click does not request the same item again.
    async disableIdle() {
      const s = get()
      const busyIds = busyKeys(s.jobs, s.pending)
      const targets = idleEntries(s.scan.entries, s.usage?.[s.usageDays])
        .filter((e) => !busyIds.has(e.key) && !s.scan.policy?.required.includes(e.itemId ?? ''))
        .map((e) => e.key)
      if (!targets.length) return
      withNotify()
      set((st) => ({ pending: targets.reduce((p, k) => toggled(p, k, true), st.pending) }))
      let completed = 0
      let skills = false
      let failed = false
      for (const key of targets) {
        let job = null
        try {
          job = await api.toggle(key, false, ...asShown(s.scan.entries.find((e) => e.key === key)))
        } catch {
          failed = true
        }
        if (job) {
          completed++
          skills ||= s.scan.entries.find((e) => e.key === key)?.source === 'skill'
        }
        // Without a job, the item cannot stay busy waiting for an event that does not come.
        else set((st) => ({ pending: toggled(st.pending, key, false) }))
      }
      if (completed) toast(tr()('toast.disabling'))
      if (skills) void warnCache()
      if (failed) toast(tr()('err.action'))
    },
    loadProfiles,
    /** "Aplicar" and "Voltar ao estado de antes": the confirmation opens at once and its button waits for the plan (R15, R17). */
    async askProfile(request: ProfileRequest, asked = false) {
      const mark = asked ? { asked } : {}
      set({ modal: { type: 'profile', target: request, change: null, ...mark } })
      const isOpen = () => {
        const m = get().modal
        return m?.type === 'profile' && m.target === request
      }
      const read = () => {
        if (request.mode === 'apply') return api.profilePreview(request.id, request.ai)
        return request.mode === 'restore' ? api.restorePreview(request.ai) : api.libraryPreview(request.id, request.ai, request.mode === 'return')
      }
      const change = await read().catch(() => null)
      if (isOpen()) set({ modal: { type: 'profile', target: request, change, failed: !change, ...mark } })
    },
    async confirmProfile() {
      const m = get().modal
      if (m?.type !== 'profile' || !m.change || m.busy) return
      withNotify()
      set({ modal: { ...m, busy: true } })
      const shown = { enable: m.change.enable.map((i) => i.id), store: m.change.store.map((i) => i.id), ...(m.change.tools ? { tools: m.change.tools } : {}) }
      const { target: request } = m
      const send = () => {
        if (request.mode === 'apply') return api.profileApply(request.id, request.ai, shown)
        return request.mode === 'restore' ? api.profileRestore(request.ai, shown) : api.libraryMove(request.id, request.ai, request.mode === 'return', shown)
      }
      const job = await orWarning(send())
      const now = get().modal
      if (now?.type !== 'profile' || now.target !== request) return
      if (!job) return set({ modal: { ...m, busy: false } })
      set({ modal: null })
      toast(tr()('toast.queued'))
    },
    saveProfile: async (p: ProfileDraft, isNew: boolean) => saved(await api.profileSave(p, isNew).catch((): ProfileSaved => ({ ok: false, code: 'failed', detail: tr()('err.action') }))),
    askProfileDelete: (id: string) => set({ modal: { type: 'profileDelete', id } }),
    async deleteProfile(id: string) {
      const r = saved(await orWarning(api.profileDelete(id)))
      const m = get().modal
      if (!r || m?.type !== 'profileDelete' || m.id !== id) return
      set({ modal: r === true ? null : { ...m, error: r } })
    },
    async pinItem(name: string, on: boolean) {
      const r = saved(await orWarning(api.profilePin(name, on)))
      if (typeof r === 'string') toast(r)
    },
    async saveBudget(ai: Ai, tokens: number | null) {
      const r = saved(await orWarning(api.budgetSave(ai, tokens)))
      if (r) toast(r === true ? tr()('pf.limitSaved') : r)
    },
    /** Disable and remove ask first, with the reason (system-tips.md R14); the command is only copied (R15). */
    askTip: (tip: SystemTip) => set({ modal: { type: 'tip', tip } }),
    async confirmTip() {
      const m = get().modal
      if (m?.type !== 'tip') return
      const e = get().scan.entries.find((x) => x.key === m.tip.target)
      set({ modal: null })
      // Changed or busy since the tip: nothing to do.
      if (!e || busyKeys(get().jobs, get().pending).has(e.key)) return
      if (m.tip.action === 'remove') await remove(e.key)
      else if (m.tip.action === 'disable' && e.enabled) await toggle(e.key)
    },
    async copyTip(tip: SystemTip) {
      const e = get().scan.entries.find((x) => x.key === tip.target)
      if (!e) return
      const ok = await api.copy(projectScopeCommand(e.id)).catch(() => false)
      toast(tr()(ok === false ? 'toast.copyFail' : 'toast.copied'))
    },
    /** Only the newest ones stay when the list is full (R16). */
    dismissTip: (id: string) => saveSettings({ dismissedTips: [...(get().settings.dismissedTips ?? []).filter((x) => x !== id), id].slice(-DISMISSED_LIMIT.items) }).catch(() => toast(tr()('err.action'))),
    showDismissedTips: () => saveSettings({ dismissedTips: [] }).catch(() => toast(tr()('err.action'))),
    askRemove: (key: string) => set({ modal: { type: 'remove', key, ...markOf(key) } }),
    remove,
    /** warningsRead: the check of the "li os avisos" box of the plan (the agent requires it when there is advanced use). */
    async confirmPlan(warningsRead = false) {
      const m = get().modal
      if (m?.type !== 'plan' || m.busy) return
      withNotify()
      const to: [ai?: InstallAi, limits?: Limits] = m.limits ? [m.ai ?? 'claude', m.limits] : m.ai && m.ai !== 'claude' ? [m.ai] : []
      if (!(await api.install(m.ids, warningsRead, m.plan?.fingerprint, m.source, ...to).catch(() => refusedPlan(store, api, toast, m)))) return
      // Closes only this plan: the new job may have already closed a plan of a replaced request, and the waiting request
      // may already be open in its place. The waiting one loses the items that became jobs.
      const current = get().modal
      const isOpen = current?.type === 'plan' && current.ids === m.ids
      set({ ...(isOpen ? { modal: null } : {}), drawer: null, view: 'activity', nextRequest: withoutHandled(get().nextRequest, 'install', m.ids) })
    },
    async mark(id: string) {
      const registry = await orWarning(api.mark(id, true))
      // Without the window key (or with an unknown id) the call comes back empty: nothing was marked.
      if (!registry) return
      set({ registry })
      toast(tr()('toast.marked'))
    },
    setJobOpen(id: string, open: boolean) {
      set((s) => ({ openJobs: toggled(s.openJobs, id, open), closedJobs: toggled(s.closedJobs, id, !open) }))
    },
    cancel: (id: string) => void orWarning(api.cancel(id)),
    answer: (id: string, sha: string | null) => void orWarning(api.answer(id, sha)),
    async clearJobs() {
      const jobs = await orWarning(api.clearJobs())
      if (jobs) set({ jobs })
    },
    /** "Copiado" only when the copy went; a refused or failed copy says to copy by hand (app-window-pwa-no-agent.md R28). */
    async copy(text: string) {
      const ok = await api.copy(text).catch(() => false)
      toast(tr()(ok === false ? 'toast.copyFail' : 'toast.copied'))
    },
    /**
     * "Enviar para o Claude.ai" of one skill (on-the-web.md R10): builds the item's .zip files if one is missing or out of
     * date, copies the .zip's full path, opens the Claude.ai skills page, shows the file in the folder and the guide in place.
     * The tab opens and the copy starts on the click itself, before the build: however long the build takes, the browser
     * neither blocks the tab nor refuses the copy for lack of the focus (R10). Without that (the demo), the copy comes first.
     */
    async webSend(key: string, name: string) {
      // Without the window key the call comes back empty: no tab opens, not even for a moment (R10).
      const handoff = get().needWindow ? null : (api.openOnClick?.() ?? null)
      const giveUp = () => {
        handoff?.load(null)
        void handoff?.copy(null)
      }
      const r = await orWarning(api.webExport(key))
      // Without the window key the call comes back empty: nothing was built, nothing is copied or opened.
      if (!r) return giveUp()
      if (!r.ok) {
        giveUp()
        return toast(webError(r))
      }
      const f = r.files.find((x) => x.name === name)
      if (!f) {
        giveUp()
        return toast(tr()('web.noSkill'))
      }
      const copied = await (handoff ? handoff.copy(f.file) : api.copy(f.file)).catch(() => false)
      const web = await api.webList().catch(() => null)
      set({ web: web || get().web, webGuide: { key, name, file: f.file, copied: copied === true } })
      if (handoff) handoff.load(CLAUDE_SKILLS_URL)
      else await open({ url: CLAUDE_SKILLS_URL })
      await open({ reveal: f.file })
    },
    /**
     * "Enviar todas (n)" and the drawer's button (R21): builds what is pending of these items, copies the folder path, opens
     * the folder and the Claude.ai skills page, and shows the checklist with one "Já enviei" per file.
     */
    async webSendMany(keys: string[]) {
      // As in webSend: the tab and the copy start on the click (R21).
      const handoff = get().needWindow ? null : (api.openOnClick?.() ?? null)
      const giveUp = () => {
        handoff?.load(null)
        void handoff?.copy(null)
      }
      const built: { key: string; name: string; file: string; size: number }[] = []
      let folder = ''
      let failure = ''
      for (const key of keys) {
        const r = await orWarning(api.webExport(key))
        if (!r) return giveUp()
        if (r.ok) {
          folder = r.folder
          built.push(...r.files.map((f) => ({ key, name: f.name, file: f.file, size: f.size })))
        } else failure ||= webError(r)
      }
      const web = (await api.webList().catch(() => null)) || get().web
      const sent = (k: string, n: string) => web.find((w) => w.key === k)?.files.find((f) => f.name === n)?.state === 'sent'
      const files = built.filter((f) => !sent(f.key, f.name))
      if (failure) toast(failure)
      if (!files.length) {
        giveUp()
        return set({ web })
      }
      const copied = await (handoff ? handoff.copy(folder) : api.copy(folder)).catch(() => false)
      set({ web, drawer: null, webGuide: null, modal: { type: 'web', files, folder, copied: copied === true } })
      if (handoff) handoff.load(CLAUDE_SKILLS_URL)
      else await open({ url: CLAUDE_SKILLS_URL })
      await open({ path: folder })
    },
    /** "Já enviei" (or undoing it) for skills of an item: the guide of that skill closes. */
    async webMarkSent(key: string, names: string[], on = true) {
      const web = await orWarning(api.webMarkSent(key, names, on))
      if (!web) return
      const g = get().webGuide
      set({ web, webGuide: g && g.key === key && names.includes(g.name) ? null : g })
      if (on) toast(tr()(names.length === 1 ? 'web.marked' : 'web.markedMany'))
    },
    closeWebGuide: () => set({ webGuide: null }),
    /** Reads the list again: after a scan, an installed skill may have changed since its upload. */
    refreshWeb() {
      api.webList().then((web) => web && set({ web }), () => undefined)
    },
    async webForget(key: string, name?: string) {
      const web = await orWarning(api.webForget(key, name ?? null))
      // Without the window key the call comes back empty: the list does not change and the screen must not lose what it shows.
      if (!web) return
      set({ web })
      toast(tr()('web.forgotten'))
    },
    async refreshHw() {
      const before = get().hw
      set({ hw: null })
      await readHw(true, before)
    },
    seeFits() {
      set((s) => ({ view: 'discover', drawer: null, filters: { ...s.filters, discover: { ...s.filters.discover, fits: true } } }))
    },
    async pickBase() {
      const p = await api.pickFolder()
      // A folder the agent refuses (400 argumento: it does not exist or does not accept writing) changes nothing: the window says so.
      if (p) await saveSettings({ base: p }).catch((e) => toast(tr()(e instanceof AgentError && e.message === 'argument' ? 'set.baseBad' : 'err.action')))
    },
    /** Fetches the tokens of these items without opening the drawer, one at a time (each plugin runs `claude plugin details`). */
    loadTokens: (() => {
      const queue: string[] = []
      let reading = false
      return async (keys: string[]) => {
        for (const k of keys) if (get().details[k] === undefined && !queue.includes(k)) queue.push(k)
        if (reading) return
        reading = true
        try {
          for (let k = queue.shift(); k !== undefined; k = queue.shift()) await loadDetails(k)
        } finally {
          reading = false
        }
      }
    })(),
    /** "Ver a lista agora": hides the first check panel until this check ends (applyScan shows it again for the next one). */
    hideCheckPanel: () => set({ checkPanelHidden: true }),
    loadAgentSources,
    askRemoveAgent: (name: string, id?: string) => set({ modal: { type: 'removeAgent', name, ...(id ? { id } : {}) } }),
    /** "Relatório de segurança": opens the view and asks the agent for the report. Reading needs no key (security-report.md R9). */
    async openSecurityReport() {
      set({ modal: { type: 'securityReport', report: null } })
      const report = await api.securityReport().catch(() => null)
      // Closed meanwhile: stays closed.
      if (get().modal?.type !== 'securityReport') return
      set({ modal: report ? { type: 'securityReport', report } : { type: 'securityReport', report: null, failed: true } })
    },
    /** "Salvar": the agent asks for the folder and writes a new Markdown file; only with the window key. */
    async saveSecurityReport() {
      // One save at a time: a second click while the folder dialog is open would open another and write a second file.
      const saving = (on: boolean) => {
        const m = get().modal
        if (m?.type === 'securityReport') set({ modal: { ...m, saving: on } })
      }
      const m = get().modal
      if (m?.type === 'securityReport' && m.saving) return
      saving(true)
      try {
        const r = await orWarning(api.saveSecurityReport())
        // Without the window key the call comes back empty: the banner already says how to confirm. Closing the dialog changes nothing.
        if (r?.ok) toast(tr()('rep.saved', r.path))
      } finally {
        saving(false)
      }
    },
    loadHooks,
    askSettingOff: (entry: HookView | PermissionView) => set({ modal: { type: 'settingOff', entry } }),
    askSettingOn: (entry: StashedView) => set({ modal: { type: 'settingOn', entry } }),
    /** After the confirmation: one queue job that switches the entry off or back on (hooks-and-permissions.md R6, R7). */
    async setting(id: string, on: boolean) {
      withNotify()
      const job = await orWarning(on ? api.settingOn(id) : api.settingOff(id))
      if (job) {
        set({ modal: null })
        return
      }
      // Without the window key the call comes back empty and the banner says how to confirm; otherwise the entry changed
      // since the read (or is no longer switched off): the tab reads again.
      if (!get().needWindow) {
        set({ modal: null })
        toast(tr()('hk.changed'))
      }
      await loadHooks()
    },
    /** After the confirmation: the agent finds the file again and moves it to the trash (usage.md R21). */
    async removeAgent(name: string, id?: string) {
      const r = await orWarning(id ? api.removeAgent(name, id) : api.removeAgent(name))
      // Without the window key the call comes back empty: the banner already says how to confirm.
      if (!r) return
      set({ modal: null })
      toast(r.ok ? (r.kept ? tr()('ua.kept', r.kept) : tr()('ua.removed')) : tr()('ua.removeFail'))
      await loadAgentSources([name])
    },
  }
}

/**
 * `install` failed. The agent refuses a plan that changed since it was shown (catalog or PC): when the plan built now is
 * another one and this plan is still open, the same modal shows it, with a warning; otherwise, the generic warning. Always null.
 */
async function refusedPlan(store: Store, api: SaApi, toast: (text: string) => void, m: { ids: string[]; plan: Plan | null; ai?: InstallAi; limits?: Limits | null }): Promise<null> {
  const t = translator(store.get().lang).t
  const shown = m.plan?.fingerprint
  const plan = shown ? await (m.limits ? api.plan(m.ids, m.ai, m.limits) : api.plan(m.ids, m.ai)).catch(() => null) : null
  const open = store.get().modal
  if (plan && plan.fingerprint !== shown && open?.type === 'plan' && open.ids === m.ids) {
    store.set({ modal: { ...open, plan } })
    toast(t('err.planChanged'))
  } else toast(t('err.action'))
  return null
}
