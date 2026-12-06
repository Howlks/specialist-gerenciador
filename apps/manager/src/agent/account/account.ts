// Google account and sync with Drive, only in the main process: the tokens never reach the window.
// Syncs after sign-in, on open, after each job, every 15 minutes and when the window regains focus.
import { createBackupStore, createDrive, syncProfile, type BackupStore } from '@specialist-agent/sync/drive'
import { AccountError } from '@specialist-agent/sync/google'
import { createDesktopLogin, type Vault, type DesktopLogin } from '@specialist-agent/sync/node'
import { choose, chosenIds, saveDevice, saveWebUpload, type Profile } from '@specialist-agent/sync/profile'
import type { AccountErrorCode, AccountState, Entry, Lang, OS, PC } from '../../shared/types.ts'
import type { LocalProfile } from './local.ts'
import { chosenHere, deviceSnapshot } from './snapshot.ts'

const EVERY = 15 * 60e3
const DEBOUNCE = 5e3
const FOCUS_GAP = 2 * 60e3

export interface AccountDeps {
  clientId: string
  clientSecret: string
  vault: Vault
  local: LocalProfile
  fetch: typeof fetch
  openBrowser: (url: string) => unknown
  lang: () => Lang
  /** `entries` is null until a read of what is installed succeeds (google-account.md R18). */
  device: () => { name: string; os: OS; app: string; entries: Entry[] | null; pc: PC | null | undefined }
  knownItem: (id: string) => boolean
  emit: (state: AccountState) => void
}

export type Account = ReturnType<typeof createAccount>

/**
 * The agent's first read of what is installed, with the account around it (R18): the user from the vault before the
 * read, without waiting for it; the account starts after it, also when it fails. A failed read goes to `failed` and
 * does not throw, so the rest of the agent's start still runs.
 */
export async function aroundFirstRead(account: Pick<Account, 'load' | 'start'> | null, read: () => Promise<void>, failed: (e: unknown) => void): Promise<void> {
  account?.load().catch(() => undefined)
  try {
    await read()
  } catch (e) {
    failed(e)
  }
  account?.start().catch(() => undefined)
}

export function createAccount(d: AccountDeps) {
  const configured = !!(d.clientId && d.clientSecret)
  let login: DesktopLogin | null = null
  let state: AccountState = { configured, user: null, busy: null, lastSync: null, error: null, chosen: [], ended: false }
  let timer: ReturnType<typeof setTimeout> | null = null
  let loop: ReturnType<typeof setInterval> | null = null
  let syncing: Promise<void> | null = null
  /** Reading the user from the vault, once, as soon as the agent starts (R18). */
  let loading: Promise<void> | null = null
  /** No sync before the first read of what is installed ends, good or not (R18). */
  let started = false
  /** Time of the last sync attempt, good or not: the window focus waits 2 minutes from it. */
  let lastTry = 0

  // Before a read of what is installed succeeds, nothing says what is here: the chosen list stays empty (R18).
  const chosen = (p: Profile) => {
    const entries = d.device().entries
    return state.user && entries ? chosenHere(chosenIds(p), entries, d.knownItem) : []
  }
  const set = (patch: Partial<AccountState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }
  const codeOf = (e: unknown): AccountErrorCode => (e instanceof AccountError ? e.code : 'network')
  const userOf = (u: { nome: string; email: string; foto?: string }) => ({ name: u.nome, email: u.email, ...(u.foto ? { picture: u.foto } : {}) })

  /**
   * Called once nobody is signed in: the local profile still has this computer only after a lost session, because "Sair"
   * and "Apagar" clear it (R19). Only a vault that is gone counts: Google's refusal deletes it (R12), while a vault that
   * is still on disk but cannot be read says nothing about Google. The device id is only read when the profile has
   * computers, so nothing is created for it.
   */
  async function endedHere(): Promise<boolean> {
    try {
      if (await d.vault.read().catch(() => 'unreadable')) return false
      const p = d.local.read()
      return Object.keys(p.dispositivos).length > 0 && !!p.dispositivos[d.local.deviceId()]
    } catch {
      return false
    }
  }

  function getLogin(): DesktopLogin | null {
    if (!configured) return null
    login ||= createDesktopLogin({ clientId: d.clientId, clientSecret: d.clientSecret, openBrowser: d.openBrowser, vault: d.vault, fetch: d.fetch, language: d.lang() })
    return login
  }

  const drive = (l: DesktopLogin) => createDrive({ token: (force) => l.token(force), fetch: d.fetch })

  /**
   * Error `sem-login`: signs out of the account in the state, without deleting the local profile. The vault is only deleted when Drive
   * refused the token (401), and without revoking at Google, so as not to sign the other computers out of the account.
   * An `invalid_grant` already deleted the vault in `token()`; an empty or unreadable vault deletes nothing.
   */
  async function lost(l: DesktopLogin, e: unknown) {
    if (e instanceof AccountError && e.status === 401) await l.forget().catch(() => undefined)
    return set({ busy: null, error: 'signed-out', user: null, chosen: [], ended: await endedHere() })
  }

  async function runSync() {
    const l = getLogin()
    if (!l || !state.user || !started) return
    lastTry = Date.now()
    set({ busy: 'sync', error: null })
    try {
      const local = d.local.read()
      const dev = d.device()
      const id = d.local.deviceId()
      // Before a read of what is installed succeeds, a computer the profile does not have yet is not added (R18).
      const withDevice = dev.entries || local.dispositivos[id] ? saveDevice(local, deviceSnapshot(local, { id, ...dev })) : local
      const r = await syncProfile(drive(l), withDevice)
      d.local.write(r.profile)
      set({ busy: null, lastSync: new Date().toISOString(), chosen: chosen(r.profile) })
    } catch (e) {
      const code = codeOf(e)
      if (code === 'signed-out') await lost(l, e)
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

  /**
   * As soon as the agent starts: the user from the vault, without the network (google-login R6), so the card never offers
   * "Entrar com Google" while the vault holds an account. No sync yet: that waits for `start` (R18).
   */
  function load(): Promise<void> {
    loading ||= (async () => {
      const l = getLogin()
      if (!l) return
      // A sign-in that started or ended while the files were read wins.
      const signingIn = () => !!state.user || state.busy === 'login'
      const user = await l.user().catch(() => null)
      if (signingIn()) return
      if (user) {
        set({ user: userOf(user), chosen: chosen(d.local.read()), ended: false })
        return
      }
      const ended = await endedHere()
      if (!signingIn()) set({ ended })
    })()
    return loading
  }

  /** After the first read of what is installed, good or not (R18): the 15-minute loop and the first sync. */
  async function start() {
    if (!getLogin()) return
    await load()
    started = true
    loop ||= setInterval(() => void sync(), EVERY)
    if (state.user) {
      set({ chosen: chosen(d.local.read()) })
      await sync()
    }
  }

  async function signIn() {
    const l = getLogin()
    if (!l || state.busy === 'login') return state
    set({ busy: 'login', error: null })
    try {
      const user = await l.signIn()
      set({ busy: null, user: userOf(user), ended: false })
      await sync()
    } catch (e) {
      set({ busy: null, error: codeOf(e) })
    }
    return state
  }

  function cancel() {
    login?.cancel()
    return state
  }

  /**
   * "Sair": deletes the vault and clears the local profile. Only this computer leaves the account (`esquecer`); revoking
   * the token at Google, which signs every computer out, is left to "Apagar meus dados do Drive" (`revoke`). If the
   * vault does not leave the disk, the next start would come back signed in: the user stays signed in and the error shows.
   */
  async function signOut(revoke = false) {
    const l = getLogin()
    if (!l) return state
    set({ busy: 'logout' })
    try {
      await (revoke ? l.signOut() : l.forget())
    } catch {
      return set({ busy: null, error: 'disk' })
    }
    d.local.clear()
    return set({ busy: null, user: null, lastSync: null, chosen: [], error: null, ended: false })
  }

  /** "Apagar meus dados do Drive": removes the file from Drive, revokes the token, clears the local copy and signs out. */
  async function erase() {
    const l = getLogin()
    if (!l || !state.user) return state
    set({ busy: 'erase', error: null })
    try {
      await drive(l).erase()
    } catch (e) {
      const code = codeOf(e)
      return code === 'signed-out' ? lost(l, e) : set({ busy: null, error: code })
    }
    return signOut(true)
  }

  function update(change: (p: Profile) => Profile) {
    if (!state.user) return state
    const next = change(d.local.read())
    d.local.write(next)
    set({ chosen: chosen(next) })
    syncSoon()
    return state
  }

  return {
    get: () => state,
    load,
    start,
    signIn,
    cancel,
    signOut: () => signOut(),
    sync: async () => (await sync(), state),
    syncSoon,
    onFocus,
    erase,
    /** "Dispensar" an item chosen on the site: it leaves My setup on all computers. Any other id changes nothing. */
    dismiss: (itemId: string) => (state.chosen.includes(itemId) ? update((p) => choose(p, [itemId], false)) : state),
    /** Skills taken to (or removed from) the "Na web" screen. */
    webSent: (names: string[], itemId: string | null, on: boolean) => update((p) => names.reduce((acc, name) => saveWebUpload(acc, name, { itemId: itemId || undefined, on }), p)),
    /** Recomputes the chosen ones after a new read of what is installed. */
    refreshChosen: () => (state.user ? set({ chosen: chosen(d.local.read()) }) : state),
    /** The library backups in Drive with this account's token (drive-backup-and-export.md); null when signed out. */
    backupStore: (): BackupStore | null => {
      const l = getLogin()
      return l && state.user ? createBackupStore({ token: (force) => l.token(force), fetch: d.fetch }) : null
    },
    /** This computer for a backup copy: its fixed id and its name. */
    computer: () => ({ id: d.local.deviceId(), name: d.device().name }),
    /** A Drive error of a backup call: `signed-out` signs out as in a sync (google-account.md R12); returns the code. */
    async driveError(e: unknown): Promise<AccountErrorCode> {
      const code = codeOf(e)
      if (code === 'signed-out' && login) await lost(login, e)
      return code
    },
    stop() {
      if (loop) clearInterval(loop)
      if (timer) clearTimeout(timer)
      login?.cancel()
    },
  }
}
