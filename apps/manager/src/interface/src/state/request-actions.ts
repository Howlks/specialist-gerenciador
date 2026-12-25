// Remove and disable requests that arrive from the site (specialist-agent:// links), roll back and skip version:
// the window shows what will change and only calls the agent after the click on confirm.
import type { Catalog } from '../../../shared/catalog'
import type { SaApi, UrlSource } from '../../../shared/api'
import { type Entry, type Job, type Lang, type PlanRequest, type RequestAction, type RequestOrigin, isOtherAi, type ProfileRequest as TerminalProfileRequest } from '../../../shared/types'
import { AgentError } from '../api/http'
import { translator } from '../i18n'
import { withNotify } from '../lib/notify'
import type { ProfileRequest, Store, UiState } from './store'

export type BulkAction = 'remove' | 'disable' | 'enable' | 'update'

const CAN: Record<BulkAction, (e: Entry) => boolean> = {
  remove: (e) => e.can.remove,
  disable: (e) => e.can.toggle && e.enabled !== false,
  enable: (e) => e.can.toggle && e.enabled === false,
  update: (e) => e.can.update,
}

/**
 * What is installed on this computer and can receive the action, for the requested catalog items. A request names no AI,
 * that is, Claude Code: it never switches or removes another AI's item (manage-cursor-and-codex.md R15).
 */
export function entriesForRequest(entries: readonly Entry[], ids: readonly string[], action: BulkAction): Entry[] {
  const wanted = new Set(ids)
  return entries.filter((e) => !!e.itemId && wanted.has(e.itemId) && (action === 'update' || !isOtherAi(e)) && CAN[action](e))
}

/** The ids outside the catalog in the warning: up to 5 names. */
export const outsideList = (outside: readonly string[]) => outside.slice(0, 5).join(', ') + (outside.length > 5 ? '...' : '')

/** The warning for ids that do not open: outside the catalog, or of a newer app (core/catalog-validate-download.md R27). */
export function outsideText(outside: readonly string[], newer: Catalog['newer'], t: ReturnType<typeof translator>['t'], lang: Lang): string {
  const names = (newer ?? []).filter((m) => outside.includes(m.id)).map((m) => (lang === 'en' && m.en?.name) || m.name)
  const unknown = outside.filter((id) => !newer?.some((m) => m.id === id))
  return [names.length ? t('err.newerIds', outsideList(names)) : '', unknown.length ? t('err.unknownIds', outsideList(unknown)) : ''].filter(Boolean).join(' ')
}

/** The source of a request from the window's address: the terminal's `open` comes as `app` (request-from-url.ts). */
export const urlSource = (from: RequestOrigin): UrlSource => (from === 'app' ? 'terminal' : from)

/** The last arguments of `toggle` and `remove`: the source, and the mark of the row on the screen, so that a key that is of another entry now changes nothing. */
export const asShown = (e: Entry | undefined, from?: UrlSource): [UrlSource?, string?] => (e?.mark ? [from, e.mark] : from ? [from] : [])

/** What the toast says when a call fails: the policy's reasons (the first two), or the generic warning. */
export function failureText(e: unknown, lang: Lang): string {
  const reasons = e instanceof AgentError ? (e.reasons ?? []) : []
  if (!reasons.length) return translator(lang).t('err.action')
  return reasons.slice(0, 2).map((r) => r[lang]).join(' ') + (reasons.length > 2 ? ` (+${reasons.length - 2})` : '')
}

const sameProfile = (x: ProfileRequest, y: ProfileRequest) => x.mode === y.mode && x.ai === y.ai && x.id === y.id

const wantedProfile = (r: TerminalProfileRequest): ProfileRequest => ('profile' in r ? { mode: 'apply', ...r.profile } : { mode: 'restore', ai: r.restore.ai })
/** The request as the terminal sent it; null for what only this window asks. */
export const terminalRequest = (r: ProfileRequest): TerminalProfileRequest | null => (r.mode === 'apply' ? { profile: { id: r.id, ai: r.ai } } : r.mode === 'restore' ? { restore: { ai: r.ai } } : null)

type Target = { action: RequestAction; ids: readonly string[] }
const requestTarget = (r: PlanRequest): Target => ({ action: r.action || 'install', ids: r.ids })
/** The action and the items of a modal that can come from a request (plan, bulk, roll back); null in the others. */
function modalTarget(m: NonNullable<UiState['modal']>): Target | null {
  if (m.type === 'plan') return { action: 'install', ids: m.ids }
  if (m.type === 'bulk') return { action: m.action, ids: m.ids }
  if (m.type === 'rollback') return { action: 'rollback', ids: [m.key] }
  return null
}
/** r requests the same action and only items of a: it is the same request again, or the rest of it after part was served. */
const inside = (r: PlanRequest, a: Target) => (r.action || 'install') === a.action && r.ids.every((id) => a.ids.includes(id))

/**
 * The waiting request, without the items this window just confirmed (as the agent does with the pending one): on closing the
 * modal, it does not reopen what already became a job.
 */
export function withoutHandled(n: PlanRequest | null, action: RequestAction, ids: readonly string[]): PlanRequest | null {
  if (!n || (n.action || 'install') !== action) return n
  const rest = n.ids.filter((id) => !ids.includes(id))
  return rest.length === n.ids.length ? n : rest.length ? { ...n, ids: rest } : null
}

export function createRequestActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  type OpenPlan = (ids: string[], from: RequestOrigin, request?: boolean, source?: UrlSource) => unknown
  const t = () => translator(get().lang).t
  /** As in the plan: ids outside the catalog become a warning instead of vanishing. Returns whether the modal opened. */
  function openBulk(action: BulkAction, ids: string[], from: RequestOrigin, request = false, source?: UrlSource) {
    const requests = [...new Set(ids)]
    // What is installed of a newer app can still be turned off and removed. Before the first read, the modal waits for it.
    const { scan, catalog } = get()
    const can = (id: string) => !!get().byId[id] || (scan.scannedAt ? scan.entries.some((e) => !!e.newer && e.itemId === id) : !!catalog.newer?.some((m) => m.id === id))
    const known = requests.filter(can)
    const outside = requests.filter((id) => !can(id))
    if (outside.length) toast(outsideText(outside, catalog.newer, t(), get().lang))
    if (known.length) set({ modal: { type: 'bulk', action, ids: known, from, ...(request ? { request } : {}), ...(source ? { source } : {}) } })
    return known.length > 0
  }
  /**
   * A request (from the site, from the terminal or from a call without the window key) opens the right confirmation.
   * request: it is the pending request of the agent, and not the one from the URL of this window.
   */
  function openRequest(r: PlanRequest, openPlan: OpenPlan, request = false) {
    if (get().needWindow) return
    // The request of this window's address: its confirmation tells the agent where it came from, for the log (log.md R11).
    const source = request ? undefined : urlSource(r.from)
    if (r.action !== 'rollback' && (!r.action || r.action === 'install')) return void openPlan(r.ids, r.from, request, source)
    let opened = false
    if (r.action !== 'rollback') opened = openBulk(r.action, r.ids, r.from, request, source)
    else if (r.ids[0] && get().scan.previous?.[r.ids[0]]) {
      set({ modal: { type: 'rollback', key: r.ids[0], ...(request ? { request } : {}), ...(source ? { source } : {}) } })
      opened = true
    } else toast(t()('rb.none'))
    // A pending request that opens nothing has already warned: it leaves the agent, otherwise it comes back on every new window.
    if (!opened && request) void api.dismissRequest().catch(() => undefined)
  }
  /** "Perfis" with the confirmation of the request open over it (core/profile-requests.md R2). */
  function openProfileRequest(r: ProfileRequest, ask: (r: ProfileRequest, asked: boolean) => unknown) {
    set({ view: 'profiles', drawer: null })
    void ask(r, true)
  }
  return {
    openRequest,
    openProfileRequest,
    /** `specialist-agent profile` asks this window to confirm. Nothing is kept in the agent: closing the confirmation ends it, here and in the other windows. */
    receiveProfileRequest(r: TerminalProfileRequest, ask: (r: ProfileRequest, asked: boolean) => unknown) {
      if (get().needWindow) return
      const wanted = wantedProfile(r)
      const m = get().modal
      if (!m) return openProfileRequest(wanted, ask)
      // The same change already open here, even by a click: it is now the terminal's request, and its answer is the answer.
      if (m.type === 'profile' && sameProfile(m.target, wanted)) return void (m.asked || set({ modal: { ...m, asked: true } }))
      // What the user is reading stays; the newest request waits for it to close.
      set({ nextProfile: wanted })
      toast(t()('req.waiting'))
    },
    /** Another window said no: the same request leaves this one, open or waiting (core/profile-requests.md R6). */
    profileAnswered(r: TerminalProfileRequest) {
      const wanted = wantedProfile(r)
      const { modal: m, nextProfile } = get()
      if (nextProfile && sameProfile(nextProfile, wanted)) set({ nextProfile: null })
      if (m?.type === 'profile' && m.asked && !m.busy && sameProfile(m.target, wanted)) set({ modal: null })
    },
    /** The pending request of the agent, at boot or in the event. null: it left (confirmed or discarded in another window). */
    receiveRequest(r: PlanRequest | null, openPlan: OpenPlan) {
      const m = get().modal
      if (!r) {
        // The modal of that request closes here too, and the waiting one leaves: confirming again would create a second job.
        set({ nextRequest: null, ...(m && 'request' in m && m.request ? { modal: null } : {}) })
        return
      }
      if (get().needWindow) return
      if (m) {
        const fromPending = 'request' in m && !!m.request
        const target = fromPending ? modalTarget(m) : null
        // The same request again (same action, same items): the open modal is still its own.
        if (target && inside(r, target) && target.ids.every((id) => r.ids.includes(id))) return void set({ nextRequest: null })
        // Does not replace what the user is viewing (a plan under review, with "li os avisos" checked): the new request waits for
        // the modal to close. The open modal stops being the one of the pending request, which is now the new one.
        const n = get().nextRequest
        const before = target || (n && requestTarget(n))
        set({ nextRequest: r, modal: fromPending ? { ...m, request: false } : m })
        // The rest of a request that another window served in part is not a new request: it waits without a warning.
        if (!before || !inside(r, before)) toast(translator(get().lang).t('req.waiting'))
        return
      }
      openRequest(r, openPlan, true)
    },
    /**
     * New job, from this or another window: the modal of a request that another one replaced (request false) and that it serves
     * closes, so nobody confirms twice. The modal of the pending one closes with the `request` event (the rest or the null).
     */
    jobAdded(j: Job) {
      const m = get().modal
      // Another window confirmed a change of the same AI: the plan shown here is no longer the one that would run.
      const profileOf = (r: ProfileRequest) => (r.mode === 'apply' || r.mode === 'restore') && j.targets.includes(`profile:${r.ai}`)
      const waiting = get().nextProfile
      if (waiting && profileOf(waiting)) set({ nextProfile: null })
      if (m?.type === 'profile' && !m.busy && profileOf(m.target)) return void set({ modal: null })
      if (!m || !('request' in m) || m.request !== false) return
      const target = modalTarget(m)
      if (!target || target.action !== j.kind) return
      // Install has catalog ids in the targets; roll back, the key, like the modal; the rest, keys of what is installed.
      const items = j.kind === 'install' || j.kind === 'rollback' ? j.targets : j.targets.map((k) => get().scan.entries.find((e) => e.key === k)?.itemId)
      if (target.ids.some((id) => items.includes(id))) set({ modal: null })
    },
    async askNewWindow() {
      await api.requestWindow?.()
    },
    openBulk,
    askRollback: (key: string) => set({ modal: { type: 'rollback', key } }),
    async confirmRollback(done: string) {
      const m = get().modal
      if (m?.type !== 'rollback') return
      // On the click, before the first await: the browser only asks on the gesture of the user.
      withNotify(get().settings.notify)
      set({ modal: null, drawer: null, nextRequest: withoutHandled(get().nextRequest, 'rollback', [m.key]) })
      // Without a job (null: without the window key, without steps or without a previous version) or with an error, nothing entered the queue.
      let job = null
      try {
        job = await api.rollback(m.key, m.source)
      } catch (e) {
        toast(failureText(e, get().lang))
        return
      }
      if (!job) {
        // null without the window key already shows the banner. With the key, the agent no longer has a previous version it can
        // restore (another window rolled back, or the check dropped it): says so, instead of the generic error.
        if (!get().needWindow) toast(translator(get().lang).t('err.noRollback'))
        return
      }
      toast(done)
      set({ view: 'activity' })
    },
    /** Skips the new version (or, with null, warns again). */
    async ignoreVersion(key: string, version: string | null, done: string) {
      // Agent error (it could not save the choice): warns, and the state stays as it was.
      const scan = await api.ignoreVersion(key, version).catch(() => toast(translator(get().lang).t('err.action')))
      // Without the window key the call comes back empty: nothing changed.
      if (!scan) return
      set((s) => ({ scan: { ...scan, lastCheck: scan.lastCheck || s.scan.lastCheck } }))
      if (done) toast(done)
    },
    async confirmBulk(done: string) {
      const m = get().modal
      if (m?.type !== 'bulk') return
      withNotify(get().settings.notify)
      const list = entriesForRequest(get().scan.entries, m.ids, m.action)
      const doneItems = list.map((e) => e.itemId!)
      set({ modal: null, drawer: null, nextRequest: withoutHandled(get().nextRequest, m.action, doneItems) })
      // Confirming the bulk of the pending request ends it, with what is not installed there: without this, the agent would remove item by
      // item and send the rest, which would reopen here between one job and another.
      if (m.request) await api.dismissRequest().catch(() => undefined)
      // Only counts what became a job: without the window key (null) or with an error, nothing entered the queue.
      let completed = 0
      let failure: unknown = null
      try {
        if (m.action === 'update') completed = (await api.update(list.map((e) => e.key), m.source)) ? 1 : 0
        else
          for (const e of list) {
            const job = m.action === 'remove' ? await api.remove(e.key, ...asShown(e, m.source)) : await api.toggle(e.key, m.action === 'enable', ...asShown(e, m.source))
            if (job) completed++
          }
      } catch (e) {
        failure = e
      }
      if (failure) toast(failureText(failure, get().lang))
      if (!completed) return
      toast(done)
      set({ view: 'activity' })
    },
  }
}
