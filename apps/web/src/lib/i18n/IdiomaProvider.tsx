'use client'
// Idioma da página: começa em português (o HTML gerado) e, no navegador, segue a escolha da pessoa.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { lerEstado, mudarEstado } from '../estado'
import { detectLang, pistasDoNavegador, type Idioma } from './detectar'
import { criarTradutor, type Tradutor } from './traduzir'

interface ValorIdioma {
  T: Tradutor
  trocar: (l: Idioma) => void
  /** O idioma da pessoa já foi detectado (antes disso, vale o português do HTML gerado). */
  pronto: boolean
}

const Contexto = createContext<ValorIdioma>({ T: criarTradutor('pt', 0), trocar: () => undefined, pronto: false })

/** `agoraInicial` é o horário do build: o HTML e a hidratação usam o mesmo, sem diferença nas datas relativas. */
export function IdiomaProvider({ agoraInicial, children }: { agoraInicial: number; children: ReactNode }) {
  const [lang, setLang] = useState<Idioma>('pt')
  const [agora, setAgora] = useState(agoraInicial)
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    setLang(detectLang({ ...pistasDoNavegador(), saved: lerEstado().lang }))
    setAgora(Date.now())
    setPronto(true)
  }, [])
  useEffect(() => {
    const raiz = document.documentElement
    raiz.lang = lang === 'en' ? 'en' : 'pt-BR'
    raiz.classList.remove('idioma-pendente')
  }, [lang])
  const trocar = useCallback((l: Idioma) => {
    setLang(l)
    mudarEstado((e) => ({ ...e, lang: l }))
    try {
      const u = new URL(location.href)
      if (u.searchParams.has('lang')) {
        u.searchParams.set('lang', l)
        history.replaceState(history.state, '', u.pathname + u.search + u.hash)
      }
    } catch {
      // sem history
    }
  }, [])
  const valor = useMemo(() => ({ T: criarTradutor(lang, agora), trocar, pronto }), [lang, agora, trocar, pronto])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useT = () => useContext(Contexto).T
export const useIdioma = () => useContext(Contexto)
