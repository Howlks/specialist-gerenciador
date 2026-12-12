'use client'
// Page language: starts in English (the generated HTML) and, in the browser, follows the user's choice (site/language.md).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { readState, changeState } from '../state'
import { detectLang, browserHints, type Language } from './detect'
import { createTranslator, type Translator } from './translate'

interface LanguageValue {
  T: Translator
  setLanguage: (l: Language) => void
  /** The user's language was already detected (before that, the English of the generated HTML applies). */
  ready: boolean
}

const Context = createContext<LanguageValue>({ T: createTranslator('en', 0), setLanguage: () => undefined, ready: false })

/** `agoraInicial` is the build time: the HTML and the hydration use the same one, with no difference in relative dates. */
export function LanguageProvider({ initialNow, children }: { initialNow: number; children: ReactNode }) {
  // The build-time language: the server render and the hydration are in English (site/language.md R4).
  const [lang, setLang] = useState<Language>('en')
  const [now, setNow] = useState(initialNow)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setLang(detectLang({ ...browserHints(), saved: readState().lang }))
    setNow(Date.now())
    setReady(true)
  }, [])
  // Only once the language is detected: before that, <html> keeps what the script before the first paint set, and the
  // body stays hidden while the page is going to switch to Portuguese (R4, R5).
  useEffect(() => {
    if (!ready) return
    const root = document.documentElement
    root.lang = lang === 'en' ? 'en' : 'pt-BR'
    root.classList.remove('lang-pending')
  }, [lang, ready])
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
