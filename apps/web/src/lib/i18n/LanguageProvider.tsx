'use client'
// Page language: starts in Portuguese (the generated HTML) and, in the browser, follows the user's choice.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { readState, changeState } from '../state'
import { detectLang, browserHints, type Language } from './detect'
import { createTranslator, type Translator } from './translate'

interface LanguageValue {
  T: Translator
  setLanguage: (l: Language) => void
  /** The user's language was already detected (before that, the Portuguese of the generated HTML applies). */
  ready: boolean
}

const Context = createContext<LanguageValue>({ T: createTranslator('pt', 0), setLanguage: () => undefined, ready: false })

/** `agoraInicial` is the build time: the HTML and the hydration use the same one, with no difference in relative dates. */
export function LanguageProvider({ initialNow, children }: { initialNow: number; children: ReactNode }) {
  const [lang, setLang] = useState<Language>('pt')
  const [now, setNow] = useState(initialNow)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setLang(detectLang({ ...browserHints(), saved: readState().lang }))
    setNow(Date.now())
    setReady(true)
  }, [])
  useEffect(() => {
    const root = document.documentElement
    root.lang = lang === 'en' ? 'en' : 'pt-BR'
    root.classList.remove('idioma-pendente')
  }, [lang])
  const setLanguage = useCallback((l: Language) => {
    setLang(l)
    changeState((e) => ({ ...e, lang: l }))
    try {
      const u = new URL(location.href)
      if (u.searchParams.has('lang')) {
        u.searchParams.set('lang', l)
        history.replaceState(history.state, '', u.pathname + u.search + u.hash)
      }
    } catch {
      // no history
    }
  }, [])
  const value = useMemo(() => ({ T: createTranslator(lang, now), setLanguage, ready }), [lang, now, setLanguage, ready])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useT = () => useContext(Context).T
export const useLanguage = () => useContext(Context)
