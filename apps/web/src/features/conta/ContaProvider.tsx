'use client'
// Google account (optional): only exists when the config has the site's client ID. Syncs My setup
// with the app file in the user's own Drive on sign-in, after changes (2 s later) and on
// returning to the tab, while the 1-hour access is valid. Once expired, shows "Sincronizar" and waits for the click.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { criarDrive, sincronizar as sincronizarDrive } from '@specialist-agent/sync/drive'
import { ehErroConta, type Usuario } from '@specialist-agent/sync/google'
import type { Dispositivo, Perfil } from '@specialist-agent/sync/perfil'
import { criarLoginWeb, type LoginWeb } from '@specialist-agent/sync/web'
import { useConfig } from '@/lib/config-contexto'
import { lerEstado, mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useMontado } from '@/lib/useMontado'
import type { Chave } from '@/lib/i18n/textos'
import { useToast } from '@/components/Toast'
import { computadores, computadoresPorItem, guardarPerfil, mesmaLista, perfilGuardado, perfilLocal, setupDoPerfil } from './sincronia'

export interface ValorConta {
  ligada: boolean
  usuario: Usuario | null
  /** Token valid now (syncs on its own). */
  ativa: boolean
  sincronizando: boolean
  ultimaSinc: number
  dispositivos: Dispositivo[]
  computadoresCom: (id: string) => string[]
  entrar: () => void
  sincronizar: () => Promise<void>
  sair: () => Promise<void>
  apagar: () => Promise<boolean>
}

const DESLIGADA: ValorConta = {
  ligada: false, usuario: null, ativa: false, sincronizando: false, ultimaSinc: 0, dispositivos: [],
  computadoresCom: () => [], entrar: () => undefined, sincronizar: async () => undefined, sair: async () => undefined, apagar: async () => false,
}
const Contexto = createContext<ValorConta>(DESLIGADA)
const ESPERA_MS = 2000

export function ContaProvider({ children }: { children: ReactNode }) {
  const { conta } = useConfig()
  const clientId = conta.googleClientIdWeb
  // only in the browser and after hydration: the generated HTML never has the account button
  const montado = useMontado()
  const login = useMemo<LoginWeb | null>(() => (clientId && montado ? criarLoginWeb({ clientId }) : null), [clientId, montado])
  if (!login) return <Contexto.Provider value={DESLIGADA}>{children}</Contexto.Provider>
  return <ContaLigada login={login}>{children}</ContaLigada>
}

function ContaLigada({ login, children }: { login: LoginWeb; children: ReactNode }) {
  const T = useT()
  const avisar = useToast()
  const { setup } = useEstado()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [ativa, setAtiva] = useState(false)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaSinc, setUltimaSinc] = useState(0)
  const ocupado = useRef(false)
  const pronta = useRef(false)

  const erro = useCallback(
    (e: unknown) => {
      const codigo = ehErroConta(e) ? (e.codigo === 'tempo' ? 'rede' : e.codigo) : 'google'
      if (codigo === 'sem-login') setAtiva(false)
      if (codigo !== 'config') avisar(T.t(`conta.erro.${codigo}` as Chave), 6000)
    },
    [avisar, T],
  )

  const sincronizar = useCallback(async () => {
    if (ocupado.current || !login.sessao()) return
    ocupado.current = true
    setSincronizando(true)
    try {
      const drive = criarDrive({ token: () => login.token() })
      const r = await sincronizarDrive(drive, perfilLocal(perfilGuardado(), lerEstado().setup))
      guardarPerfil(r.perfil)
      setPerfil(r.perfil)
      const ids = setupDoPerfil(r.perfil)
      if (!mesmaLista(ids, lerEstado().setup)) {
        mudarEstado((e) => ({ ...e, setup: ids }))
        if (r.recebido) avisar(T.t('conta.recebido'))
      }
      pronta.current = true
      setUltimaSinc(Date.now())
    } catch (e) {
      erro(e)
    } finally {
      ocupado.current = false
      setSincronizando(false)
    }
  }, [login, avisar, T, erro])

  // On open: prepares Google (the click on "Entrar" cannot wait for the script) and resumes the session.
  useEffect(() => {
    void login.preparar().catch(() => undefined)
    setPerfil(perfilGuardado())
    const s = login.sessao()
    setUsuario(s?.usuario ?? login.ultimoUsuario())
    setAtiva(!!s)
    if (s) void sincronizar()
    return login.aoMudar((nova) => {
      setAtiva(!!nova)
      if (nova) setUsuario(nova.usuario)
    })
  }, [login, sincronizar])

  // Setup changed: syncs 2 s later (only after the first sync).
  useEffect(() => {
    if (!ativa || !pronta.current) return
    const t = setTimeout(() => void sincronizar(), ESPERA_MS)
    return () => clearTimeout(t)
  }, [setup, ativa, sincronizar])

  // Back to the tab: syncs if the access is still valid.
  useEffect(() => {
    const foco = () => {
      if (login.sessao()) void sincronizar()
      else setAtiva(false)
    }
    window.addEventListener('focus', foco)
    return () => window.removeEventListener('focus', foco)
  }, [login, sincronizar])

  // Called right in the click: no await before it, otherwise the browser blocks the Google window.
  const entrar = useCallback(() => {
    login.entrar().then(
      (s) => {
        setUsuario(s.usuario)
        setAtiva(true)
        void sincronizar()
      },
      erro,
    )
  }, [login, sincronizar, erro])

  const sair = useCallback(async () => {
    await login.sair()
    guardarPerfil(null)
    setPerfil(null)
    setUsuario(null)
    setAtiva(false)
    pronta.current = false
    avisar(T.t('conta.saiu'))
  }, [login, avisar, T])

  const apagar = useCallback(async () => {
    try {
      await criarDrive({ token: () => login.token() }).apagar()
      guardarPerfil(null)
      setPerfil(null)
      pronta.current = false
      avisar(T.t('conta.apagado'))
      return true
    } catch (e) {
      erro(e)
      return false
    }
  }, [login, avisar, T, erro])

  const porItem = useMemo(() => computadoresPorItem(perfil), [perfil])
  const valor = useMemo<ValorConta>(
    () => ({ ligada: true, usuario, ativa, sincronizando, ultimaSinc, dispositivos: computadores(perfil), computadoresCom: (id) => porItem.get(id) ?? [], entrar, sincronizar, sair, apagar }),
    [usuario, ativa, sincronizando, ultimaSinc, perfil, porItem, entrar, sincronizar, sair, apagar],
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useConta = () => useContext(Contexto)
