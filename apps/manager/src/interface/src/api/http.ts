// The window talks to the local agent through its own address (127.0.0.1): each call is a POST and events arrive via SSE.
// The session goes on its own in the cookie (HttpOnly): the window JavaScript never sees the secret code.
// Changing what is installed also requires the window key, which arrives once in the # of the entry URL. It stays in
// memory and in the storage of this address (other ports and other sites cannot read it), never in a cookie.
import { STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { CALLS, EVENTS, type ClickHandoff, type SaApi, type SaEvent, type SaEvents } from '../../../shared/api'
import { CLAIM_FRAGMENT, PROFILE_REQUESTS, READY_EVENT, ROUTES, WINDOW_HEADER } from '../../../shared/routes'
import type { OpenTarget } from '../../../shared/types'

export type ErrorCode = 'no-agent' | 'no-session' | 'error'

/** The window does not have the key: the change became a pending request and the window shows how to confirm. */
export const NO_KEY_EVENT = 'sa:no-key'

/** This address's storage; null when the browser blocks it. */
function storage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

let windowKey: string | null = null
const readKey = (): string | null => {
  if (windowKey) return windowKey
  try {
    windowKey = storage()?.getItem(STORAGE_KEYS.windowKey) ?? null
  } catch {
    windowKey = null
  }
  return windowKey
}

/** Exchanges the code that came in the # of the entry URL for the window key (and removes the code from the URL). */
export async function claimWindow(base = ''): Promise<boolean> {
  const m = new RegExp(`(?:^#|&)${CLAIM_FRAGMENT}=([\\w-]{16,100})`).exec(location.hash)
  if (!m) return !!readKey()
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const r = await fetch(`${base}${ROUTES.window}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: m[1] }), credentials: 'same-origin' })
    const j = (await r.json().catch(() => null)) as { key?: string } | null
    if (!r.ok || !j?.key) return !!readKey()
    windowKey = j.key
    try {
      storage()?.setItem(STORAGE_KEYS.windowKey, j.key)
    } catch {
      // no storage: the key is valid while the page stays open
    }
    return true
  } catch {
    return !!readKey()
  }
}

export class AgentError extends Error {
  readonly code: ErrorCode
  /** The team policy refused the change: why, in both languages (core/team-policy.md R14). */
  readonly reasons: { pt: string; en: string }[] | undefined
  constructor(code: ErrorCode, message?: string, reasons?: { pt: string; en: string }[]) {
    super(message || code)
    this.code = code
    this.reasons = reasons
    this.name = 'AgentError'
  }
}

/** How long to wait before reopening the events when the browser gave up on them. */
export const RECONNECT_DELAY = 3000

/** The connection to the agent dropped (true): the window shows a warning; when the agent comes back, the page reloads (R13, R22). */
export const CONNECTION_EVENT = 'sa:connection'

/** Copies through the browser; without permission, uses the old way (selection + copy). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'absolute'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

/**
 * On the click, before the build (on-the-web.md R10): starts a clipboard write whose text comes later, while this window still
 * has the focus and the click, and opens an empty tab, which the browser only allows during the click. Where the browser has
 * no such write (no `ClipboardItem`), the copy happens when the text arrives, and may be refused.
 */
export function openOnClick(): ClickHandoff {
  let give: (text: string | null) => void = () => undefined
  const later = new Promise<string | null>((ok) => (give = ok))
  let early: Promise<boolean> | null = null
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const blob = later.then((t) => {
        if (t === null) throw new Error('no text')
        return new Blob([t], { type: 'text/plain' })
      })
      blob.catch(() => undefined) // giving up is not an unhandled error
      early = navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]).then(
        () => true,
        () => false,
      )
    }
  } catch {
    early = null
  }
  let tab: Window | null = null
  try {
    tab = window.open('', '_blank')
  } catch {
    tab = null
  }
  return {
    load(url) {
      if (!url) return void tab?.close()
      // Only a web address, as in `open`. The tab loses the link to this window before it gets the page.
      if (!/^https?:\/\//i.test(url)) return void tab?.close()
      if (!tab || tab.closed) return void window.open(url, '_blank', 'noopener,noreferrer')
      tab.opener = null
      tab.location.href = url
    },
    async copy(text) {
      give(text)
      if (text === null) return false
      if (early && (await early)) return true
      return copyText(text)
    },
  }
}

export function createHttpApi(base = ''): SaApi {
  const listeners = new Map<SaEvent, Set<(data: unknown) => void>>()
  let source: EventSource | null = null
  let dropped = false

  async function call(name: string, args: unknown[]) {
    let r: Response
    try {
      const key = readKey()
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (key) headers[WINDOW_HEADER] = key
      r = await fetch(`${base}${ROUTES.call}${name}`, { method: 'POST', headers, body: JSON.stringify(args), credentials: 'same-origin' })
    } catch {
      throw new AgentError('no-agent')
    }
    if (r.status === 401) throw new AgentError('no-session')
    const j = (await r.json().catch(() => null)) as { ok?: boolean; value?: unknown; error?: string; stored?: boolean; reasons?: { pt: string; en: string }[] } | null
    // Without the window key, the change does not run: the window warns and offers to open a window that can confirm.
    if (r.status === 403 && j?.error === 'confirm') {
      window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { stored: j.stored === true } }))
      return null
    }
    if (!r.ok || !j?.ok) throw new AgentError('error', j?.error, j?.error === 'policy' ? j.reasons : undefined)
    return j.value
  }

  /**
   * The browser gave up on the stream. If the session is no longer valid (the secret code changed with the window open), reopening
   * does not help: reloads, and the window shows "Entre pelo atalho". If it is valid, or the agent does not respond, tries again later.
   */
  async function retry() {
    await new Promise((r) => setTimeout(r, RECONNECT_DELAY))
    try {
      const r = await fetch(`${base}${ROUTES.session}`, { credentials: 'same-origin' })
      if (r.status === 401) return location.reload()
    } catch {
      // no agent: keeps trying
    }
    connect()
  }

  function connect() {
    if (source) return
    // Only a window that can confirm says it shows a profile request: without the key, the terminal asks (core/profile-requests.md R2).
    source = new EventSource(`${base}${ROUTES.events}${readKey() ? `?${PROFILE_REQUESTS}=1` : ''}`)
    // Came back after dropping (the agent restarted or updated): reloads to fetch everything again.
    source.addEventListener(READY_EVENT, () => {
      if (dropped) location.reload()
    })
    source.addEventListener('error', () => {
      // 401 (the secret code changed with the window open) or another response that is not the stream: the browser gives up
      // for good (CLOSED). Tries again on its own, otherwise the ready event never arrives and the drop warning stays forever.
      if (source?.readyState === 2) {
        source.close()
        source = null
        void retry()
      }
      if (dropped) return
      dropped = true
      window.dispatchEvent(new CustomEvent(CONNECTION_EVENT, { detail: true }))
    })
    for (const ev of EVENTS) {
      source.addEventListener(ev, (e) => {
        let data: unknown
        try {
          data = JSON.parse((e as MessageEvent).data)
        } catch {
          return
        }
        listeners.get(ev)?.forEach((fn) => fn(data))
      })
    }
  }

  const calls = Object.fromEntries(CALLS.map((name) => [name, (...args: unknown[]) => call(name, args)])) as Record<string, (...a: unknown[]) => Promise<unknown>>
  // Copying and opening links belong to the window itself (the browser handles them); folders the agent opens in the system.
  calls.copy = (text) => copyText(String(text ?? ''))
  calls.open = async (target) => {
    const t = target as OpenTarget
    if ('url' in t) {
      // Only a web address, as in the agent and in the demo: a catalog or feed link with another scheme does not open.
      if (!/^https?:\/\//i.test(t.url)) return false
      window.open(t.url, '_blank', 'noopener,noreferrer')
      return true
    }
    return call('open', [t])
  }

  return {
    ...calls,
    openOnClick: () => openOnClick(),
    async requestWindow() {
      await fetch(`${base}${ROUTES.newWindow}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', credentials: 'same-origin' }).catch(() => undefined)
    },
    on<E extends SaEvent>(ev: E, fn: (data: SaEvents[E]) => void) {
      connect()
      const list = listeners.get(ev) || new Set()
      list.add(fn as (d: unknown) => void)
      listeners.set(ev, list)
      return () => {
        list.delete(fn as (d: unknown) => void)
      }
    },
  } as unknown as SaApi
}
