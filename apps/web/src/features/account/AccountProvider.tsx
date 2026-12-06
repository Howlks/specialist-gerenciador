'use client'
// Google account (optional): only exists when the config has the site's client ID. Keeps My setup in step with the
// app file in the user's own Drive by itself while the 1-hour access is valid: on sign-in, on open, when the tab comes
// back, 2 s after a change and every 2 minutes while the tab is visible (site-google-account.md R5). Once expired,
// shows "Sincronizar" and waits for the click: the browser token model gets no new token without one.
// "Sair" sends nothing to Google; only "Apagar meus dados do Drive" revokes, because the revocation ends the
// manager's session too (R13, R14).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createDrive, syncProfile as syncDriveProfile, type FileStamp } from '@specialist-agent/sync/drive'
import { isAccountError, isBlocked, type ErrorCode, type User } from '@specialist-agent/sync/google'
import type { Device, Profile } from '@specialist-agent/sync/profile'
import { createWebLogin, EXPIRY_MARGIN_MS, type WebLogin } from '@specialist-agent/sync/web'
import { driveShareOn } from '@/lib/config'
import { useConfig } from '@/lib/config-context'
import { readState, changeState, useAppState } from '@/lib/state'
import { browserStorage } from '@/lib/storage'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import type { Key } from '@/lib/i18n/texts'
import { useToast } from '@/components/Toast'
import { createDriveFile, type DriveFile } from '../drive/drive-file'
import { computers, computersByItem, saveProfile, sameList, storedProfile, localProfile, profileSetup } from './sync'

/** An account error code; `blocked` is the Google window the browser blocked (R15). */
export type AccountErrorCode = Exclude<ErrorCode, 'timeout' | 'config'> | 'blocked'

export interface AccountValue {
  enabled: boolean
  user: User | null
  /** Token valid now (syncs on its own). */
  active: boolean
  syncing: boolean
  lastSync: number
  /** The last error, kept until the next good sync (R15). */
  lastError: { code: AccountErrorCode; at: number } | null
  devices: Device[]
  computersWith: (id: string) => string[]
  signIn: () => void
  sync: () => Promise<void>
  signOut: () => Promise<void>
  erase: () => Promise<boolean>
  /** Send and open a pack through Drive (drive.file, asked only in the click); null while the feature is off or nobody is signed in (site/drive-share.md R1). */
  driveFile: DriveFile | null
}

const SIGNED_OUT: AccountValue = {
  enabled: false, user: null, active: false, syncing: false, lastSync: 0, lastError: null, devices: [],
  computersWith: () => [], signIn: () => undefined, sync: async () => undefined, signOut: async () => undefined, erase: async () => false,
  driveFile: null,
}
const Context = createContext<AccountValue>(SIGNED_OUT)
const WAIT_MS = 2000
/** While the tab is visible and the access valid, a sync every 2 minutes (R5). */
export const POLL_MS = 120_000

/** The text of an account error: a blocked window reuses the Drive share's text (R15). */
export const accountErrorKey = (code: AccountErrorCode): Key => (code === 'blocked' ? 'drive.error.blocked' : (`account.error.${code}` as Key))

const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'

export function AccountProvider({ children }: { children: ReactNode }) {
  const config = useConfig()
  const { conta } = config
  const clientId = conta.googleClientIdWeb
  // only in the browser and after hydration: the generated HTML never has the account button
  const mounted = useMounted()
  const login = useMemo<WebLogin | null>(() => (clientId && mounted ? createWebLogin({ clientId, storage: browserStorage() }) : null), [clientId, mounted])
  // The Drive share needs the Picker app id and the browser key too; its token is asked only in the click.
  const driveOn = !!login && driveShareOn(config)
  if (!login) return <Context.Provider value={SIGNED_OUT}>{children}</Context.Provider>
  return <AccountOn login={login} driveOn={driveOn}>{children}</AccountOn>
}

function AccountOn({ login, driveOn, children }: { login: WebLogin; driveOn: boolean; children: ReactNode }) {
  const T = useT()
  const notify = useToast()
  const { conta } = useConfig()
  const { setup } = useAppState()
  const [user, setUser] = useState<User | null>(null)
  // One Drive access per account: signing out or another account gets a new one, and the old token is
  // forgotten, never revoked (site/drive-share.md R3).
  const driveAccount = user ? user.id || user.email : ''
  const driveFile = useMemo<DriveFile | null>(
    () => (driveOn && driveAccount ? createDriveFile({ clientId: conta.googleClientIdWeb, appId: conta.googlePickerAppId, apiKey: conta.googlePickerKey }) : null),
    [driveOn, driveAccount, conta.googleClientIdWeb, conta.googlePickerAppId, conta.googlePickerKey],
  )
  useEffect(() => () => driveFile?.forget(), [driveFile])
  const [active, setActive] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState(0)
  const [lastError, setLastError] = useState<AccountValue['lastError']>(null)
  const busy = useRef(false)
  // A sync asked for while another one runs: it runs once, right after (R5).
  const again = useRef(false)
  const ready = useRef(false)
  // The Drive file after the last sync of this page and the setup it carried: a poll that lists the same file, with
  // nothing changed here, stops at the listing (R5a).
  const stamp = useRef<{ file: FileStamp; setup: readonly string[] } | null>(null)
  // Goes up on "Sair" and "Apagar": a sync that was running then keeps its result out of this browser.
  const session = useRef(0)

  const error = useCallback(
    (e: unknown) => {
      const raw = isAccountError(e) ? (e.code === 'timeout' ? 'network' : e.code) : 'google'
      if (raw === 'config') return
      const code: AccountErrorCode = isBlocked(e) ? 'blocked' : raw
      if (code === 'signed-out') setActive(false)
      // Closing the Google window is a choice, not a failure: the last result stays as it was.
      if (code !== 'canceled') setLastError({ code, at: Date.now() })
      notify(T.t(accountErrorKey(code)), 6000)
    },
    [notify, T],
  )

  const sync = useCallback(async (): Promise<void> => {
    if (busy.current) {
      again.current = true
      return
    }
    // Expired access: the top bar shows "Sincronizar" and the next click signs in again.
    if (!login.session()) {
      again.current = false
      return setActive(false)
    }
    // Hidden tab: nothing goes out; the tab coming back syncs (R5).
    if (tabHidden()) return
    busy.current = true
    setSyncing(true)
    const started = session.current
    try {
      // After a 401, token(true) marks the session as expired: Google only gives another token with a click.
      const drive = createDrive({ token: (forceNew) => login.token(forceNew) })
      const setupNow = readState().setup
      const last = stamp.current && sameList(stamp.current.setup, setupNow) ? stamp.current.file : null
      const r = await syncDriveProfile(drive, localProfile(storedProfile(), setupNow), last)
      if (started !== session.current) return
      if (!r.unchanged) {
        saveProfile(r.profile)
        setProfile(r.profile)
        const ids = profileSetup(r.profile)
        if (!sameList(ids, readState().setup)) {
          changeState((e) => ({ ...e, setup: ids }))
          if (r.received) notify(T.t('account.received'))
        }
      }
      // The setup this file carries: a change made here while the sync ran differs from it, so the next sync sends it.
      stamp.current = { file: r.stamp, setup: r.unchanged ? setupNow : profileSetup(r.profile) }
      ready.current = true
      setLastSync(Date.now())
      setLastError(null)
    } catch (e) {
      stamp.current = null
      if (started === session.current) error(e)
    } finally {
      busy.current = false
      setSyncing(false)
      if (again.current) {
        again.current = false
        void sync()
      }
    }
  }, [login, notify, T, error])

  // On open: prepares Google (the click on "Entrar" cannot wait for the script) and resumes the session.
  useEffect(() => {
    void login.prepare().catch(() => undefined)
    setProfile(storedProfile())
    const s = login.session()
    setUser(s?.user ?? login.lastUser())
    setActive(!!s)
    if (s) void sync()
    return login.onChange((next) => {
      setActive(!!next)
      if (next) setUser(next.user)
      // Signed out in another tab (R18): the account is gone here too, and with it the Drive file access.
      else if (!login.lastUser()) {
        setUser(null)
        setLastError(null)
        ready.current = false
        stamp.current = null
      }
    })
  }, [login, sync])

  // Setup changed: syncs 2 s later (only after the first sync, and only when it differs from what the last sync carried).
  useEffect(() => {
    if (!active || !ready.current) return
    if (stamp.current && sameList(stamp.current.setup, setup)) return
    const t = setTimeout(() => void sync(), WAIT_MS)
    return () => clearTimeout(t)
  }, [setup, active, sync])

  // The access expires with the tab in focus: the top bar switches to "Sincronizar" on time.
  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = () => {
      const s = login.session()
      if (!s) return setActive(false)
      timer = setTimeout(check, Math.max(0, s.expiresAt - EXPIRY_MARGIN_MS - Date.now()) + 1000)
    }
    check()
    return () => clearTimeout(timer)
  }, [active, login])

  // Back to the tab (it becomes visible or the window gets focus): syncs if the access is still valid. Never opens
  // the Google window: an expired access waits for the click on "Sincronizar" (R4).
  useEffect(() => {
    const back = () => {
      if (tabHidden()) return
      if (login.session()) void sync()
      else setActive(false)
    }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [login, sync])

  // Every 2 minutes while the tab is visible and the access valid (R5). sync() itself skips a hidden tab and marks an
  // expired access; the listing stops a poll that finds nothing new after one request (R5a).
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => {
      if (!tabHidden()) void sync()
    }, POLL_MS)
    return () => clearInterval(t)
  }, [active, sync])

  // Called right in the click: no await before it, otherwise the browser blocks the Google window.
  const signIn = useCallback(() => {
    login.signIn().then(
      (s) => {
        setUser(s.user)
        setActive(true)
        stamp.current = null
        void sync()
      },
      error,
    )
  }, [login, sync, error])

  const leave = useCallback(() => {
    session.current++
    saveProfile(null)
    setProfile(null)
    setUser(null)
    setActive(false)
    setLastError(null)
    ready.current = false
    stamp.current = null
  }, [])

  // "Sair": this browser only. Nothing goes to Google, so the manager stays signed in on every computer (R13).
  const signOut = useCallback(async () => {
    driveFile?.forget()
    login.forget()
    leave()
    notify(T.t('account.signedOut'), 10000)
  }, [login, notify, T, driveFile, leave])

  // Deletes the Drive file and signs out: a session left open would write the file again on the next sync. The only
  // place that revokes the access with Google, which also disconnects the app on every computer (R14).
  const erase = useCallback(async () => {
    try {
      await createDrive({ token: (forceNew) => login.token(forceNew) }).erase()
    } catch (e) {
      error(e)
      return false
    }
    driveFile?.forget()
    await login.signOut()
    leave()
    notify(T.t('account.erased'))
    return true
  }, [login, notify, T, error, driveFile, leave])

  const byItem = useMemo(() => computersByItem(profile), [profile])
  const value = useMemo<AccountValue>(
    () => ({ enabled: true, user, active, syncing, lastSync, lastError, devices: computers(profile), computersWith: (id) => byItem.get(id) ?? [], signIn, sync, signOut, erase, driveFile: user ? driveFile : null }),
    [user, active, syncing, lastSync, lastError, profile, byItem, signIn, sync, signOut, erase, driveFile],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useAccount = () => useContext(Context)
