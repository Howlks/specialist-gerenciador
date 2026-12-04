'use client'
// Google account (optional): only exists when the config has the site's client ID. Syncs My setup
// with the app file in the user's own Drive on sign-in, after changes (2 s later) and on
// returning to the tab, while the 1-hour access is valid. Once expired, shows "Sincronizar" and waits for the click.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createDrive, syncProfile as syncDriveProfile } from '@specialist-agent/sync/drive'
import { isAccountError, type User } from '@specialist-agent/sync/google'
import type { Device, Profile } from '@specialist-agent/sync/profile'
import { createWebLogin, EXPIRY_MARGIN_MS, type WebLogin } from '@specialist-agent/sync/web'
import { useConfig } from '@/lib/config-context'
import { readState, changeState, useAppState } from '@/lib/state'
import { browserStorage } from '@/lib/storage'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import type { Key } from '@/lib/i18n/texts'
import { useToast } from '@/components/Toast'
import { computers, computersByItem, saveProfile, sameList, storedProfile, localProfile, profileSetup } from './sync'

export interface AccountValue {
  ligada: boolean
  usuario: User | null
  /** Token valid now (syncs on its own). */
  ativa: boolean
  sincronizando: boolean
  ultimaSinc: number
  dispositivos: Device[]
  computadoresCom: (id: string) => string[]
  entrar: () => void
  sincronizar: () => Promise<void>
  sair: () => Promise<void>
  apagar: () => Promise<boolean>
}

const SIGNED_OUT: AccountValue = {
  ligada: false, usuario: null, ativa: false, sincronizando: false, ultimaSinc: 0, dispositivos: [],
  computadoresCom: () => [], entrar: () => undefined, sincronizar: async () => undefined, sair: async () => undefined, apagar: async () => false,
}
const Context = createContext<AccountValue>(SIGNED_OUT)
const WAIT_MS = 2000

export function AccountProvider({ children }: { children: ReactNode }) {
  const { conta } = useConfig()
  const clientId = conta.googleClientIdWeb
  // only in the browser and after hydration: the generated HTML never has the account button
  const mounted = useMounted()
  const login = useMemo<WebLogin | null>(() => (clientId && mounted ? createWebLogin({ clientId, armazenamento: browserStorage() }) : null), [clientId, mounted])
  if (!login) return <Context.Provider value={SIGNED_OUT}>{children}</Context.Provider>
  return <AccountOn login={login}>{children}</AccountOn>
}

function AccountOn({ login, children }: { login: WebLogin; children: ReactNode }) {
  const T = useT()
  const notify = useToast()
  const { setup } = useAppState()
  const [usuario, setUser] = useState<User | null>(null)
  const [ativa, setActive] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [sincronizando, setSyncing] = useState(false)
  const [ultimaSinc, setLastSync] = useState(0)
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

  const sincronizar = useCallback(async () => {
    if (busy.current) return
    // Expired access: the top bar shows "Sincronizar" and the next click signs in again.
    if (!login.sessao()) return setActive(false)
    busy.current = true
    setSyncing(true)
    try {
      // After a 401, token(true) marks the session as expired: Google only gives another token with a click.
      const drive = createDrive({ token: (forceNew) => login.token(forceNew) })
      const r = await syncDriveProfile(drive, localProfile(storedProfile(), readState().setup))
      saveProfile(r.perfil)
      setProfile(r.perfil)
      const ids = profileSetup(r.perfil)
      if (!sameList(ids, readState().setup)) {
        changeState((e) => ({ ...e, setup: ids }))
        if (r.recebido) notify(T.t('account.recebido'))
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
    void login.preparar().catch(() => undefined)
    setProfile(storedProfile())
    const s = login.sessao()
    setUser(s?.usuario ?? login.ultimoUsuario())
    setActive(!!s)
    if (s) void sincronizar()
    return login.aoMudar((next) => {
      setActive(!!next)
      if (next) setUser(next.usuario)
    })
  }, [login, sincronizar])

  // Setup changed: syncs 2 s later (only after the first sync).
  useEffect(() => {
    if (!ativa || !ready.current) return
    const t = setTimeout(() => void sincronizar(), WAIT_MS)
    return () => clearTimeout(t)
  }, [setup, ativa, sincronizar])

  // The access expires with the tab in focus: the top bar switches to "Sincronizar" on time.
  useEffect(() => {
    if (!ativa) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = () => {
      const s = login.sessao()
      if (!s) return setActive(false)
      timer = setTimeout(check, Math.max(0, s.expiraEm - EXPIRY_MARGIN_MS - Date.now()) + 1000)
    }
    check()
    return () => clearTimeout(timer)
  }, [ativa, login])

  // Back to the tab: syncs if the access is still valid.
  useEffect(() => {
    const focus = () => {
      if (login.sessao()) void sincronizar()
      else setActive(false)
    }
    window.addEventListener('focus', focus)
    return () => window.removeEventListener('focus', focus)
  }, [login, sincronizar])

  // Called right in the click: no await before it, otherwise the browser blocks the Google window.
  const entrar = useCallback(() => {
    login.entrar().then(
      (s) => {
        setUser(s.usuario)
        setActive(true)
        void sincronizar()
      },
      error,
    )
  }, [login, sincronizar, error])

  const sair = useCallback(async () => {
    await login.sair()
    saveProfile(null)
    setProfile(null)
    setUser(null)
    setActive(false)
    ready.current = false
    notify(T.t('account.saiu'))
  }, [login, notify, T])

  // Deletes the Drive file and signs out as "Sair" does: a session left open would write the file again on the next sync.
  const apagar = useCallback(async () => {
    try {
      await createDrive({ token: (forceNew) => login.token(forceNew) }).apagar()
    } catch (e) {
      error(e)
      return false
    }
    await login.sair()
    saveProfile(null)
    setProfile(null)
    setUser(null)
    setActive(false)
    ready.current = false
    notify(T.t('account.apagado'))
    return true
  }, [login, notify, T, error])

  const byItem = useMemo(() => computersByItem(profile), [profile])
  const value = useMemo<AccountValue>(
    () => ({ ligada: true, usuario, ativa, sincronizando, ultimaSinc, dispositivos: computers(profile), computadoresCom: (id) => byItem.get(id) ?? [], entrar, sincronizar, sair, apagar }),
    [usuario, ativa, sincronizando, ultimaSinc, profile, byItem, entrar, sincronizar, sair, apagar],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useAccount = () => useContext(Context)
