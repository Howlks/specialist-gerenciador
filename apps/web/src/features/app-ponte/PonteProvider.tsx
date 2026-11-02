'use client'
// Conexão com o app aberto no computador. Lê o que está instalado a cada 30 s com a aba visível
// e manda o plano de instalação; o app sempre pede confirmação antes de instalar.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { existeItem } from '@/lib/catalogo'
import { useConfig } from '@/lib/config-contexto'
import { lerEstado, mudarEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useToast } from '@/components/Toast'
import { linkInstalar } from './links'
import { acharApp, enderecoApp, enviarPlano, lerInstalados, lerJSON, ponteLiberada, portasDoApp, type InfoApp, type InstaladoApp } from './ponte'

interface EstadoPonte {
  on: boolean
  porta: number
  info: InfoApp | null
  itens: Record<string, InstaladoApp>
  lidoEm: number
}

interface ValorPonte extends EstadoPonte {
  liberada: boolean
  conectando: boolean
  conectar: (manual: boolean) => Promise<void>
  reler: () => Promise<boolean>
  desconectar: () => void
  enviar: (ids: readonly string[]) => Promise<void>
}

const DESLIGADA: EstadoPonte = { on: false, porta: 0, info: null, itens: {}, lidoEm: 0 }
const Contexto = createContext<ValorPonte | null>(null)

export function PonteProvider({ children }: { children: ReactNode }) {
  const config = useConfig()
  const T = useT()
  const avisar = useToast()
  const [estado, setEstado] = useState<EstadoPonte>(DESLIGADA)
  const [conectando, setConectando] = useState(false)
  const [liberada, setLiberada] = useState(false)
  const atual = useRef(estado)
  atual.current = estado
  const ocupado = useRef(false)

  const reler = useCallback(async () => {
    const porta = atual.current.porta
    if (!porta) return false
    try {
      const itens = lerInstalados(await lerJSON(`${enderecoApp(porta)}/v1/state`, 2500), existeItem)
      setEstado((e) => (JSON.stringify(e.itens) === JSON.stringify(itens) ? { ...e, lidoEm: Date.now() } : { ...e, itens, lidoEm: Date.now() }))
      return true
    } catch {
      setEstado((e) => ({ ...e, on: false, itens: {} }))
      return false
    }
  }, [])

  const conectar = useCallback(
    async (manual: boolean) => {
      if (!ponteLiberada()) {
        if (manual) avisar(T.t('app.notHere'), 5000)
        return
      }
      if (ocupado.current) return
      ocupado.current = true
      if (manual) setConectando(true)
      try {
        const salvo = lerEstado()
        const achou = await acharApp(portasDoApp(config.app.porta), salvo.appPort, manual)
        if (!achou) {
          if (manual) avisar(T.t('app.notFound'), 7000)
          return
        }
        let itens: Record<string, InstaladoApp> = {}
        try {
          itens = lerInstalados(await lerJSON(`${enderecoApp(achou.porta)}/v1/state`, 2500), existeItem)
        } catch {
          itens = {}
        }
        setEstado({ on: true, porta: achou.porta, info: achou.info, itens, lidoEm: Date.now() })
        mudarEstado((e) => (e.app && e.appPort === achou.porta ? e : { ...e, app: true, appPort: achou.porta }))
        if (manual) avisar(T.t('app.connected'))
      } finally {
        ocupado.current = false
        if (manual) setConectando(false)
      }
    },
    [avisar, T, config.app.porta],
  )

  const desconectar = useCallback(() => {
    mudarEstado((e) => ({ ...e, app: false }))
    setEstado(DESLIGADA)
    avisar(T.t('app.disconnected'))
  }, [avisar, T])

  const enviar = useCallback(
    async (lista: readonly string[]) => {
      const ids = [...new Set(lista.filter(existeItem))]
      if (!ids.length) return avisar(T.t('app.nothing'))
      const { on, porta } = atual.current
      if (!on || !porta) {
        location.href = linkInstalar(ids)
        return avisar(T.t('app.opening'), 5000)
      }
      const r = await enviarPlano(porta, ids)
      if (r === 'proibido') avisar(T.t('app.forbidden'), 6000)
      else if (r === 'ok') avisar(T.t('app.sent'), 6000)
      else {
        avisar(T.t('app.sendFail'), 6000)
        void reler()
      }
    },
    [avisar, T, reler],
  )

  // Procura sozinho só se a pessoa já conectou antes; relê a cada 30 s com a aba visível.
  useEffect(() => {
    const ok = ponteLiberada()
    setLiberada(ok)
    if (ok && lerEstado().app) void conectar(false)
    const tick = () => {
      if (document.visibilityState === 'hidden') return
      if (atual.current.on) void reler()
      else if (lerEstado().app) void conectar(false)
    }
    const id = setInterval(() => {
      if (atual.current.on) tick()
    }, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [conectar, reler])

  const valor = useMemo(() => ({ ...estado, liberada, conectando, conectar, reler, desconectar, enviar }), [estado, liberada, conectando, conectar, reler, desconectar, enviar])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function usePonte(): ValorPonte {
  const v = useContext(Contexto)
  if (!v) throw new Error('usePonte fora do PonteProvider')
  return v
}
