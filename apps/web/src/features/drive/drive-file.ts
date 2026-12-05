// Google Drive with the drive.file scope, to send and open a pack (docs/specs/site/drive-share.md).
// The access is asked for apart from the sign-in, only in a click (incremental consent), with its own token client set to
// include_granted_scopes false, so the token covers only drive.file. The token lives in this object's memory only:
// never in localStorage, never in the sign-in session.
// Important: call `prepare()` when the page opens and `save` or `pick` directly in the click, with no await before,
// otherwise the browser blocks the Google window.
import { AccountError, URLS, request, revoke } from '@specialist-agent/sync/google'
import { loadGIS, EXPIRY_MARGIN_MS } from '@specialist-agent/sync/web'

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
/** The Google API loader that brings the Picker. */
export const PICKER_SCRIPT = 'https://apis.google.com/js/api.js'
/** The most the site reads from a picked file. */
export const MAX_READ_BYTES = 64 * 1024
const FILE_TYPE = 'text/plain'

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

/** The piece of `google.accounts.oauth2` this access uses: a token client of its own. */
export interface FileOAuth2 {
  initTokenClient(cfg: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string; message?: string }) => void
  }): TokenClient
}

export interface PickerResponse {
  action?: string
  docs?: { id?: string; name?: string }[]
}

interface PickerBuilder {
  addView(view: unknown): PickerBuilder
  setOAuthToken(token: string): PickerBuilder
  setDeveloperKey(key: string): PickerBuilder
  setAppId(id: string): PickerBuilder
  setLocale(locale: string): PickerBuilder
  setTitle(title: string): PickerBuilder
  setCallback(fn: (r: PickerResponse) => void): PickerBuilder
  build(): { setVisible(visible: boolean): void; dispose?(): void }
}

/** The piece of `google.picker` this access uses. */
export interface PickerApi {
  PickerBuilder: new () => PickerBuilder
  DocsView: new (viewId?: string) => { setMimeTypes(types: string): unknown }
  ViewId: { DOCS: string }
}

export interface DriveFileOptions {
  clientId: string
  /** The Google Cloud project number: with drive.file, it lets the site read the file the user picks. */
  appId: string
  /** The browser key of the Picker. */
  apiKey: string
  loadOAuth?: () => Promise<FileOAuth2>
  loadPicker?: () => Promise<PickerApi>
  fetch?: typeof fetch
  now?: () => number
}

export interface SavedFile {
  id: string
  /** The file page in Drive, where the user shares it. */
  link: string
}

export interface DriveFile {
  /** Loads the Google scripts. Call when the page opens. */
  prepare(): Promise<void>
  /** Creates a text file in the user's Drive. Call directly in the click. */
  save(file: { name: string; text: string }, hint?: string): Promise<SavedFile>
  /** Opens the Picker and returns the picked file's text (at most MAX_READ_BYTES), or null when the Picker is closed. Call directly in the click. */
  pick(options: { locale: string; title: string }, hint?: string): Promise<string | null>
  /** Sign-out or another account: revokes the memory token (best effort), drops it and ends a pending request (R3). */
  forget(): void
}

/** The browser blocked the Google window (GIS `popup_failed_to_open`): the user refused nothing (R7). */
export class DriveBlockedError extends AccountError {
  constructor(message = 'the browser blocked the Google window') {
    super('canceled', message)
  }
}

type WindowWithGoogle = Window & {
  gapi?: { load(name: string, cb: { callback: () => void; onerror?: () => void }): void }
  google?: { picker?: PickerApi }
}

/** Injects the Google API loader once and loads the Picker. */
export function loadPicker(doc: Document = document, timeoutMs = 15_000): Promise<PickerApi> {
  const view = doc.defaultView as WindowWithGoogle | null
  const ready = () => view?.google?.picker
  const already = ready()
  if (already) return Promise.resolve(already)
  return new Promise((resolve, reject) => {
    const fail = () => reject(new AccountError('network', 'could not load the Google Picker'))
    const timer = setTimeout(fail, timeoutMs)
    let script = doc.querySelector<HTMLScriptElement>(`script[src="${PICKER_SCRIPT}"]`)
    if (!script) {
      script = doc.createElement('script')
      script.src = PICKER_SCRIPT
      script.async = true
      script.defer = true
      doc.head.appendChild(script)
    }
    let asked = false
    const check = () => {
      const p = ready()
      if (p) {
        clearTimeout(timer)
        return resolve(p)
      }
      if (view?.gapi && !asked) {
        asked = true
        view.gapi.load('picker', {
          callback: check,
          onerror: () => {
            clearTimeout(timer)
            fail()
          },
        })
      } else if (!asked) setTimeout(check, 50)
    }
    script.addEventListener('load', check, { once: true })
    script.addEventListener('error', () => {
      clearTimeout(timer)
      fail()
    })
    check()
  })
}

const isDriveLink = (x: unknown): x is string => typeof x === 'string' && /^https:\/\/drive\.google\.com\/\S+$/.test(x)

export function createDriveFile(op: DriveFileOptions): DriveFile {
  if (!op.clientId || !op.appId || !op.apiKey) throw new AccountError('config', 'the Drive share is not configured')
  const f = op.fetch || globalThis.fetch
  const now = op.now || Date.now
  const loadOAuth = op.loadOAuth || (() => loadGIS() as unknown as Promise<FileOAuth2>)
  const getPicker = op.loadPicker || (() => loadPicker())
  let client: TokenClient | null = null
  let loading: Promise<void> | null = null
  let pending: { resolve: (t: string) => void; reject: (e: unknown) => void } | null = null
  // Only here, in memory (drive-share.md R3).
  let memory: { token: string; expiresAt: number } | null = null

  async function onToken(r: TokenResponse) {
    const p = pending
    pending = null
    // Nobody waits for it any more (the account was forgotten meanwhile): the token goes back to Google.
    if (!p) return void (r.access_token && revoke(r.access_token, f).catch(() => undefined))
    try {
      if (r.error || !r.access_token) {
        throw new AccountError(r.error === 'access_denied' ? 'denied' : 'google', r.error_description || r.error || 'no token')
      }
      if (!String(r.scope || '').split(/\s+/).includes(DRIVE_FILE_SCOPE)) {
        await revoke(r.access_token, f)
        throw new AccountError('denied', 'the Drive file permission was left unchecked')
      }
      memory = { token: r.access_token, expiresAt: now() + Number(r.expires_in || 3600) * 1000 }
      p.resolve(r.access_token)
    } catch (e) {
      p.reject(e)
    }
  }

  function prepare(): Promise<void> {
    if (!loading) {
      loading = loadOAuth().then((g) => {
        client = g.initTokenClient({
          client_id: op.clientId,
          scope: DRIVE_FILE_SCOPE,
          include_granted_scopes: false,
          callback: (r) => void onToken(r),
          error_callback: (e) => {
            const p = pending
            pending = null
            if (e?.type === 'popup_failed_to_open') p?.reject(new DriveBlockedError(e.message || e.type))
            else p?.reject(new AccountError(e?.type === 'popup_closed' ? 'canceled' : 'google', e?.message || e?.type))
          },
        })
      })
      loading.catch(() => {
        loading = null
      })
      // The Picker loads alongside; a failure here shows only when the user asks for it.
      void getPicker().catch(() => undefined)
    }
    return loading
  }

  function ask(hint?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      pending?.reject(new AccountError('canceled'))
      pending = { resolve, reject }
      client!.requestAccessToken(hint ? { prompt: '', login_hint: hint } : { prompt: '' })
    })
  }

  /** The token in memory while valid; otherwise the Google window, still inside the click. */
  function token(hint?: string): Promise<string> {
    if (memory && memory.expiresAt - EXPIRY_MARGIN_MS > now()) return Promise.resolve(memory.token)
    memory = null
    if (client) return ask(hint)
    return prepare().then(() => ask(hint))
  }

  /** Drive refused the token: it is forgotten, so the next click asks again. */
  async function checked(r: Response, what: string): Promise<Response> {
    if (r.status === 401) {
      memory = null
      throw new AccountError('signed-out', 'Drive refused the token', 401)
    }
    if (!r.ok) throw new AccountError('google', `${what} answered ${r.status}`, r.status)
    return r
  }

  async function save(file: { name: string; text: string }, hint?: string): Promise<SavedFile> {
    const t = await token(hint)
    const boundary = 'sa-pack-' + Math.random().toString(36).slice(2)
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify({ name: file.name, mimeType: FILE_TYPE }),
      `--${boundary}`,
      `Content-Type: ${FILE_TYPE}; charset=UTF-8`,
      '',
      file.text,
      `--${boundary}--`,
      '',
    ].join('\r\n')
    const r = await checked(
      await request(f, `${URLS.upload}?uploadType=multipart&fields=id,webViewLink`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${t}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      }),
      'the upload',
    )
    const d = (await r.json()) as { id?: unknown; webViewLink?: unknown }
    if (typeof d.id !== 'string' || !d.id) throw new AccountError('google', 'the upload answered without an id')
    return { id: d.id, link: isDriveLink(d.webViewLink) ? d.webViewLink : `https://drive.google.com/file/d/${encodeURIComponent(d.id)}/view` }
  }

  async function read(id: string, t: string): Promise<string> {
    const r = await checked(
      await request(f, `${URLS.files}/${encodeURIComponent(id)}?alt=media`, { headers: { Authorization: `Bearer ${t}`, Range: `bytes=0-${MAX_READ_BYTES - 1}` } }),
      'the download',
    )
    return (await r.text()).slice(0, MAX_READ_BYTES)
  }

  async function pick(options: { locale: string; title: string }, hint?: string): Promise<string | null> {
    const t = await token(hint)
    const picker = await getPicker()
    const id = await new Promise<string | null>((resolve) => {
      const docs = new picker.DocsView(picker.ViewId.DOCS)
      docs.setMimeTypes(FILE_TYPE)
      const built = new picker.PickerBuilder()
        .addView(docs)
        .setOAuthToken(t)
        .setDeveloperKey(op.apiKey)
        .setAppId(op.appId)
        .setLocale(options.locale)
        .setTitle(options.title)
        .setCallback((r) => {
          // "loaded" comes first; only "picked" and "cancel" end it.
          if (r.action === 'picked') resolve(r.docs?.[0]?.id || null)
          else if (r.action === 'cancel') resolve(null)
        })
        .build()
      built.setVisible(true)
    })
    return id ? read(id, t) : null
  }

  function forget() {
    const m = memory
    memory = null
    const p = pending
    pending = null
    p?.reject(new AccountError('canceled', 'the account changed'))
    if (m) void revoke(m.token, f).catch(() => undefined)
  }

  return { prepare, save, pick, forget }
}
