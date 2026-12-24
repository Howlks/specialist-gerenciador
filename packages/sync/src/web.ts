// Sign in with Google on the site, through Google Identity Services (token model, no server).
// The token lasts about 1 hour. After that, a click on "Sincronizar" asks for another: if the user already authorized,
// the Google window opens and closes by itself.
// Important: call `signIn()` directly in the click, with no await before, otherwise the browser blocks the Google window.
// `prepare()` contacts Google, which sets a cookie: call it early only for someone who already signed in on this browser.
import { SCOPES, AccountError, BlockedError, URLS, fetchUser, revoke, hasDriveScope, type User } from './google.ts'

export interface WebSession {
  user: User
  accessToken: string
  /** Date in milliseconds when the token expires. */
  expiresAt: number
}

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}

interface TokenClient {
  requestAccessToken(options?: { prompt?: string; login_hint?: string }): void
}

/** The piece of `google.accounts.oauth2` that we use. */
export interface GoogleOAuth2 {
  initTokenClient(cfg: {
    client_id: string
    scope: string
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string; message?: string }) => void
  }): TokenClient
}

export interface WebLoginOptions {
  clientId: string
  /** Where to store the session. Default: localStorage (goes away if the browser blocks it). */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  /** Loads the Google library. In the tests, a fake one. */
  load?: () => Promise<GoogleOAuth2>
  fetch?: typeof fetch
  now?: () => number
}

export interface WebLogin {
  /** Starts loading the Google library. `signIn()` does it when nobody did before. */
  prepare(): Promise<void>
  /** Stored session with a valid token, or null. */
  session(): WebSession | null
  /** Last account used in this browser, even with the token expired (to show "Continuar como…"). */
  lastUser(): User | null
  /** Opens the Google window. Call it directly in the click. */
  signIn(): Promise<WebSession>
  /**
   * Valid token or AccountError('signed-out'). With `forceNew` (Google refused the stored token, a 401), the session
   * is marked as expired and it fails with `signed-out`: the token model cannot renew without a click.
   */
  token(forceNew?: boolean): Promise<string>
  /**
   * Revokes the access with Google and deletes the session from this browser. The revocation removes the whole grant of
   * the project, the manager's included: only "Apagar meus dados do Drive" uses it (core/google-login.md R15).
   */
  signOut(): Promise<void>
  /** Deletes the session from this browser and sends nothing to Google: the site's "Sair". */
  forget(): void
  /** Notifies when the session changes (also in another tab). Returns the function to stop listening. */
  onChange(fn: (s: WebSession | null) => void): () => void
}

/** Where the session is stored; the same name as STORAGE_KEYS.account in core/storage-keys.ts, which moves a 3.2.0-era key here. */
const STORAGE_KEY = 'sa-account'
/** The token counts as expired this long before `expiraEm`. */
export const EXPIRY_MARGIN_MS = 60_000

type WindowWithGoogle = Window & { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }

/** Injects the Google script once and waits for it to be ready. */
export function loadGIS(doc: Document = document, timeoutMs = 15_000): Promise<GoogleOAuth2> {
  const view = doc.defaultView as WindowWithGoogle | null
  const ready = () => view?.google?.accounts?.oauth2
  const already = ready()
  if (already) return Promise.resolve(already)
  return new Promise((resolve, reject) => {
    let script = doc.querySelector<HTMLScriptElement>(`script[src="${URLS.script}"]`)
    if (!script) {
      script = doc.createElement('script')
      script.src = URLS.script
      script.async = true
      script.defer = true
      doc.head.appendChild(script)
    }
    const timer = setTimeout(() => reject(new AccountError('network', 'could not load the Google sign-in')), timeoutMs)
    const check = () => {
      const g = ready()
      if (g) {
        clearTimeout(timer)
        resolve(g)
      } else setTimeout(check, 50)
    }
    script.addEventListener('load', check, { once: true })
    script.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new AccountError('network', 'could not load the Google sign-in'))
    })
    check()
  })
}

function defaultStorage(): WebLoginOptions['storage'] {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function createWebLogin(op: WebLoginOptions): WebLogin {
  if (!op.clientId) throw new AccountError('config', 'the Google client ID is missing')
  const storage = op.storage === undefined ? defaultStorage() : op.storage
  const f = op.fetch || globalThis.fetch
  const now = op.now || Date.now
  const load = op.load || (() => loadGIS())
  const listeners = new Set<(s: WebSession | null) => void>()
  let loading: Promise<void> | null = null
  let pending: { resolve: (s: WebSession) => void; reject: (e: unknown) => void } | null = null
  let client: TokenClient | null = null

  const readStored = (): Partial<WebSession> | null => {
    try {
      const t = storage?.getItem(STORAGE_KEY)
      return t ? (JSON.parse(t) as Partial<WebSession>) : null
    } catch {
      return null
    }
  }
  const save = (s: WebSession | null) => {
    let stored = false
    try {
      if (s) {
        storage?.setItem(STORAGE_KEY, JSON.stringify(s))
        stored = !!storage
      } else storage?.removeItem(STORAGE_KEY)
    } catch {
      // browser without storage: the session is valid only in this tab
    }
    persisted = stored
    memory = s
    for (const fn of listeners) fn(validSession(s))
  }
  let memory: WebSession | null = null
  // True when this tab's session reached the storage: the storage is then the truth, so a sign-out
  // in another tab (which deletes it) also ends the session here.
  let persisted = false

  const validSession = (s: Partial<WebSession> | null): WebSession | null =>
    s && s.user && s.accessToken && typeof s.expiresAt === 'number' && s.expiresAt - EXPIRY_MARGIN_MS > now() ? (s as WebSession) : null

  async function onToken(r: TokenResponse) {
    const p = pending
    pending = null
    if (!p) return
    try {
      if (r.error || !r.access_token) {
        throw new AccountError(r.error === 'access_denied' ? 'denied' : 'google', r.error_description || r.error || 'no token')
      }
      if (!hasDriveScope(r.scope)) {
        // The token was granted without the Drive permission: it is of no use, so it is dropped. Never revoked: the
        // revocation would remove the whole grant of the project and sign the manager out (core/google-login.md R2).
        throw new AccountError('denied', 'the permission for the app folder on Drive was left unchecked')
      }
      const user = await fetchUser(r.access_token, f)
      const s: WebSession = { user, accessToken: r.access_token, expiresAt: now() + Number(r.expires_in || 3600) * 1000 }
      save(s)
      p.resolve(s)
    } catch (e) {
      p.reject(e)
    }
  }

  function prepare(): Promise<void> {
    if (!loading) {
      loading = load().then((g) => {
        client = g.initTokenClient({
          client_id: op.clientId,
          scope: SCOPES.join(' '),
          callback: (r) => void onToken(r),
          error_callback: (e) => {
            const p = pending
            pending = null
            if (e?.type === 'popup_failed_to_open') p?.reject(new BlockedError(e.message || e.type))
            else p?.reject(new AccountError(e?.type === 'popup_closed' ? 'canceled' : 'google', e?.message || e?.type))
          },
        })
      })
      loading.catch(() => {
        loading = null
      })
    }
    return loading
  }

  function requestToken(): Promise<WebSession> {
    return new Promise((resolve, reject) => {
      pending?.reject(new AccountError('canceled'))
      pending = { resolve, reject }
      const hint = readStored()?.user?.email
      client!.requestAccessToken(hint ? { prompt: '', login_hint: hint } : { prompt: '' })
    })
  }

  function signIn(): Promise<WebSession> {
    // Already loaded: asks right away, still inside the click.
    if (client) return requestToken()
    return prepare().then(requestToken)
  }

  const current = (): WebSession | null => (persisted ? validSession(readStored()) : validSession(memory) || validSession(readStored()))

  async function token(forceNew = false): Promise<string> {
    const s = current()
    if (!s) throw new AccountError('signed-out', 'the sign-in expired')
    if (forceNew) {
      // The stored token was refused: it expires now (the user stays for "Continuar como…") and every tab shows "Sincronizar".
      save({ ...s, expiresAt: 0 })
      throw new AccountError('signed-out', 'Google refused the stored token')
    }
    return s.accessToken
  }

  async function signOut() {
    const s = readStored() || memory
    if (s?.accessToken) await revoke(s.accessToken, f)
    save(null)
  }

  function forget() {
    save(null)
  }

  function onChange(fn: (s: WebSession | null) => void) {
    listeners.add(fn)
    const otherTab = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) fn(validSession(readStored()))
    }
    const w = typeof window === 'undefined' ? null : window
    w?.addEventListener('storage', otherTab)
    return () => {
      listeners.delete(fn)
      w?.removeEventListener('storage', otherTab)
    }
  }

  return {
    prepare,
    session: current,
    lastUser: () => (readStored()?.user as User | undefined) || null,
    signIn,
    token,
    signOut,
    forget,
    onChange,
  }
}

/** For tests and to know whether Google has already been loaded. */
export const _internal = { STORAGE_KEY }
