'use client'
// Google account (optional): only exists when the config has the site's client ID. Syncs My setup
// with the app file in the user's own Drive on sign-in, after changes (2 s later) and on
// returning to the tab, while the 1-hour access is valid. Once expired, shows "Sincronizar" and waits for the click.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createDrive, syncProfile as syncDriveProfile } from '@specialist-agent/sync/drive'
import { isAccountError, type User } from '@specialist-agent/sync/google'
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

export interface AccountValue {
  enabled: boolean
  user: User | null
  /** Token valid now (syncs on its own). */
  active: boolean
  syncing: boolean
  lastSync: number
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
  enabled: false, user: null, active: false, syncing: false, lastSync: 0, devices: [],
  computersWith: () => [], signIn: () => undefined, sync: async () => undefined, signOut: async () => undefined, erase: async () => false,
  driveFile: null,
}
const Context = createContext<AccountValue>(SIGNED_OUT)
const WAIT_MS = 2000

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
  // forgotten and revoked (site/drive-share.md R3).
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
  const busy = useRef(false)
  const ready = useRef(false)

  const error = useCallback(
    (e: unknown) => {
      const code = isAccountError(e) ? (e.code === 'timeout' ? 'network' : e.code) : 'google'
      if (code === 'signed-out') setActive(false)
      if (code !== 'config') notify(T.t(`account.error.${code}` as Key), 6000)
    },
    [notify, T],
  )

  const sync = useCallback(async () => {
    if (busy.current) return
    // Expired access: the top bar shows "Sincronizar" and the next click signs in again.
    if (!login.session()) return setActive(false)
    busy.current = true
    setSyncing(true)
    try {
      // After a 401, token(true) marks the session as expired: Google only gives another token with a click.
      const drive = createDrive({ token: (forceNew) => login.token(forceNew) })
      const r = await syncDriveProfile(drive, localProfile(storedProfile(), readState().setup))
      saveProfile(r.profile)
      setProfile(r.profile)
      const ids = profileSetup(r.profile)
      if (!sameList(ids, readState().setup)) {
        changeState((e) => ({ ...e, setup: ids }))
        if (r.received) notify(T.t('account.received'))
      }
      ready.current = true
      setLastSync(Date.now())
    } catch (e) {
      error(e)
    } finally {
      busy.current = false
      setSyncing(false)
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
        ready.current = false
      }
    })
  }, [login, sync])

  // Setup changed: syncs 2 s later (only after the first sync).
  useEffect(() => {
    if (!active || !ready.current) return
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

  // Back to the tab: syncs if the access is still valid.
  useEffect(() => {
    const focus = () => {
      if (login.session()) void sync()
      else setActive(false)
    }
    window.addEventListener('focus', focus)
    return () => window.removeEventListener('focus', focus)
  }, [login, sync])

  // Called right in the click: no await before it, otherwise the browser blocks the Google window.
  const signIn = useCallback(() => {
    login.signIn().then(
      (s) => {
        setUser(s.user)
        setActive(true)
        void sync()
      },
      error,
    )
  }, [login, sync, error])

  const signOut = useCallback(async () => {
    driveFile?.forget()
    await login.signOut()
    saveProfile(null)
    setProfile(null)
    setUser(null)
    setActive(false)
    ready.current = false
    notify(T.t('account.signedOut'))
  }, [login, notify, T, driveFile])

  // Deletes the Drive file and signs out as "Sair" does: a session left open would write the file again on the next sync.
  const erase = useCallback(async () => {
    try {
      await createDrive({ token: (forceNew) => login.token(forceNew) }).erase()
    } catch (e) {
      error(e)
      return false
    }
    driveFile?.forget()
    await login.signOut()
    saveProfile(null)
    setProfile(null)
    setUser(null)
    setActive(false)
    ready.current = false
    notify(T.t('account.erased'))
    return true
  }, [login, notify, T, error, driveFile])

  const byItem = useMemo(() => computersByItem(profile), [profile])
  const value = useMemo<AccountValue>(
    () => ({ enabled: true, user, active, syncing, lastSync, devices: computers(profile), computersWith: (id) => byItem.get(id) ?? [], signIn, sync, signOut, erase, driveFile: user ? driveFile : null }),
    [user, active, syncing, lastSync, profile, byItem, signIn, sync, signOut, erase, driveFile],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useAccount = () => useContext(Context)
