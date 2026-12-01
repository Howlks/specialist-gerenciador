// Google account and sync with Drive, only in the main process: the tokens never reach the window.
// Syncs after sign-in, on open, after each job, every 15 minutes and when the window regains focus.
import { criarDrive, sincronizar } from '@specialist-agent/sync/drive'
import { ErroConta } from '@specialist-agent/sync/google'
import { criarLoginDesktop, type Cofre, type LoginDesktop } from '@specialist-agent/sync/node'
import { escolher, escolhidos, salvarDispositivo, salvarEnvioWeb, type Perfil } from '@specialist-agent/sync/perfil'
import type { AccountErrorCode, AccountState, Entry, Lang, OS, PC } from '../../shared/types.ts'
import type { LocalProfile } from './local.ts'
import { chosenHere, deviceSnapshot } from './snapshot.ts'

const EVERY = 15 * 60e3
const DEBOUNCE = 5e3
const FOCUS_GAP = 2 * 60e3

export interface AccountDeps {
  clientId: string
  clientSecret: string
  cofre: Cofre
  local: LocalProfile
  fetch: typeof fetch
  openBrowser: (url: string) => unknown
  lang: () => Lang
  device: () => { nome: string; os: OS; app: string; entries: Entry[]; pc: PC | null | undefined }
  knownItem: (id: string) => boolean
  emit: (state: AccountState) => void
}

export type Account = ReturnType<typeof createAccount>

export function createAccount(d: AccountDeps) {
  const configured = !!(d.clientId && d.clientSecret)
  let login: LoginDesktop | null = null
  let state: AccountState = { configured, user: null, busy: null, lastSync: null, error: null, chosen: [] }
  let timer: ReturnType<typeof setTimeout> | null = null
  let loop: ReturnType<typeof setInterval> | null = null
  let syncing: Promise<void> | null = null
  /** Time of the last sync attempt, good or not: the window focus waits 2 minutes from it. */
  let lastTry = 0

  const chosen = (p: Perfil) => (state.user ? chosenHere(escolhidos(p), d.device().entries, d.knownItem) : [])
  const set = (patch: Partial<AccountState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }
  const codeOf = (e: unknown): AccountErrorCode => (e instanceof ErroConta ? e.codigo : 'rede')

  function getLogin(): LoginDesktop | null {
    if (!configured) return null
    login ||= criarLoginDesktop({ clientId: d.clientId, clientSecret: d.clientSecret, abrirNavegador: d.openBrowser, cofre: d.cofre, fetch: d.fetch, idioma: d.lang() })
    return login
  }

  const drive = (l: LoginDesktop) => criarDrive({ token: (forcar) => l.token(forcar), fetch: d.fetch })

  /**
   * Error `sem-login`: signs out of the account in the state, without deleting the local profile. The vault is only deleted when Drive
   * refused the token (401), and without revoking at Google, so as not to sign the other computers out of the account.
   * An `invalid_grant` already deleted the vault in `token()`; an empty or unreadable vault deletes nothing.
   */
  async function lost(l: LoginDesktop, e: unknown) {
    if (e instanceof ErroConta && e.status === 401) await l.esquecer().catch(() => undefined)
    return set({ busy: null, error: 'sem-login', user: null, chosen: [] })
  }

  async function runSync() {
    const l = getLogin()
    if (!l || !state.user) return
    lastTry = Date.now()
    set({ busy: 'sync', error: null })
    try {
      const local = d.local.read()
      const dev = d.device()
      const id = d.local.deviceId()
      const withDevice = salvarDispositivo(local, deviceSnapshot(local, { id, ...dev }))
      const r = await sincronizar(drive(l), withDevice)
      d.local.write(r.perfil)
      set({ busy: null, lastSync: new Date().toISOString(), chosen: chosen(r.perfil) })
    } catch (e) {
      const code = codeOf(e)
      if (code === 'sem-login') await lost(l, e)
      else set({ busy: null, error: code })
    }
  }

  /** Syncs now (one at a time; whoever arrives during a sync waits for the same one). */
  function sync(): Promise<void> {
    syncing ||= runSync().finally(() => (syncing = null))
    return syncing
  }

  /** Groups several consecutive changes (install, update, remove) into a single sync. */
  function syncSoon() {
    if (!state.user) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void sync()
    }, DEBOUNCE)
  }

  /** Window focus: syncs if the last attempt (even the one that failed) is more than 2 minutes old. */
  function onFocus() {
    if (state.user && !state.busy && Date.now() - lastTry > FOCUS_GAP) void sync()
  }

  async function start() {
    const l = getLogin()
    if (!l) return
    const user = await l.usuario().catch(() => null)
    set({ user: user ? { nome: user.nome, email: user.email, ...(user.foto ? { foto: user.foto } : {}) } : null, chosen: user ? chosen(d.local.read()) : [] })
    loop ||= setInterval(() => void sync(), EVERY)
    if (user) await sync()
  }

  async function signIn() {
    const l = getLogin()
    if (!l || state.busy === 'login') return state
    set({ busy: 'login', error: null })
    try {
      const user = await l.entrar()
      set({ busy: null, user: { nome: user.nome, email: user.email, ...(user.foto ? { foto: user.foto } : {}) } })
      await sync()
    } catch (e) {
      set({ busy: null, error: codeOf(e) })
    }
    return state
  }

  function cancel() {
    login?.cancelar()
    return state
  }

  async function signOut(error: AccountErrorCode | null = null) {
    const l = getLogin()
    if (!l) return state
    set({ busy: 'logout' })
    await l.sair().catch(() => undefined)
    d.local.clear()
    return set({ busy: null, user: null, lastSync: null, chosen: [], error })
  }

  /** "Apagar meus dados do Drive": removes the file from Drive, clears the local copy and signs out of the account. */
  async function erase() {
    const l = getLogin()
    if (!l || !state.user) return state
    set({ busy: 'erase', error: null })
    try {
      await drive(l).apagar()
    } catch (e) {
      const code = codeOf(e)
      return code === 'sem-login' ? lost(l, e) : set({ busy: null, error: code })
    }
    return signOut()
  }

  function update(change: (p: Perfil) => Perfil) {
    if (!state.user) return state
    const next = change(d.local.read())
    d.local.write(next)
    set({ chosen: chosen(next) })
    syncSoon()
    return state
  }

  return {
    get: () => state,
    start,
    signIn,
    cancel,
    signOut: () => signOut(),
    sync: async () => (await sync(), state),
    syncSoon,
    onFocus,
    erase,
    /** "Dispensar" an item chosen on the site: it leaves My setup on all computers. */
    dismiss: (itemId: string) => update((p) => escolher(p, [itemId], false)),
    /** Skills taken to (or removed from) the "Na web" screen. */
    webSent: (names: string[], itemId: string | null, on: boolean) => update((p) => names.reduce((acc, nome) => salvarEnvioWeb(acc, nome, { itemId: itemId || undefined, on }), p)),
    /** Recomputes the chosen ones after a new read of what is installed. */
    refreshChosen: () => (state.user ? set({ chosen: chosen(d.local.read()) }) : state),
    stop() {
      if (loop) clearInterval(loop)
      if (timer) clearTimeout(timer)
      login?.cancelar()
    },
  }
}
