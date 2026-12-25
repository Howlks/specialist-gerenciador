'use client'
// Page language: starts in English (the generated HTML) and, in the browser, follows the user's choice (site/language.md).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { plainRoute } from '../site-path'
import { readState, changeState } from '../state'
import { detectLang, browserHints, type Language } from './detect'
import { createTranslator, type Translator } from './translate'

interface LanguageValue {
  T: Translator
  /** The language of the address: 'pt' under /pt, where it is fixed; '' where the page follows the visitor (R17). */
  address: 'pt' | ''
  setLanguage: (l: Language) => void
  /** The user's language was already detected (before that, the English of the generated HTML applies). */
  ready: boolean
}

const Context = createContext<LanguageValue>({ T: createTranslator('en', 0), address: '', setLanguage: () => undefined, ready: false })

/** The English address of a page under /pt, with its search (without `lang`) and its hash. */
export function englishAddress({ pathname, search, hash }: { pathname: string; search: string; hash: string }): string {
  const q = new URLSearchParams(search)
  q.delete('lang')
  return plainRoute(pathname) + (q.size ? `?${q}` : '') + hash
}

/** `agoraInicial` is the build time: the HTML and the hydration use the same one, with no difference in relative dates. */
export function LanguageProvider({ initialNow, address = '', children }: { initialNow: number; address?: 'pt' | ''; children: ReactNode }) {
  // The build-time language: the server render and the hydration are in English, or in Portuguese under /pt (site/language.md R4, R17).
  const [lang, setLang] = useState<Language>(address || 'en')
  const [now, setNow] = useState(initialNow)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!address) setLang(detectLang({ ...browserHints(), saved: readState().lang }))
    setNow(Date.now())
    setReady(true)
  }, [address])
  // Only once the language is detected: before that, <html> keeps what the script before the first paint set, and the
  // body stays hidden while the page is going to switch to Portuguese (R4, R5).
  useEffect(() => {
    if (!ready) return
    const root = document.documentElement
    root.lang = lang === 'en' ? 'en' : 'pt-BR'
    root.classList.remove('lang-pending')
  }, [lang, ready])
  const setLanguage = useCallback((l: Language) => {
    changeState((e) => ({ ...e, lang: l }))
    if (address === 'pt' && l === 'en') {
      // The English page is another address; the saved choice opens it in English (R7).
      location.assign(englishAddress(location))
      return
    }
    setLang(l)
    try {
      const u = new URL(location.href)
      if (u.searchParams.has('lang')) {
        u.searchParams.set('lang', l)
        history.replaceState(history.state, '', u.pathname + u.search + u.hash)
      }
    } catch {
      // no history
    }
  }, [address])
  const value = useMemo(() => ({ T: createTranslator(lang, now), address, setLanguage, ready }), [lang, now, address, setLanguage, ready])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useT = () => useContext(Context).T
export const useLanguage = () => useContext(Context)
