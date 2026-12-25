'use client'
// "Pular para o conteúdo": the first Tab stop of every page, hidden until it gets the focus (site/site-header.md R9).
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './SkipLink.module.css'

export const MAIN_ID = 'content'

export function SkipLink() {
  const T = useT()
  return (
    <a
      className={s.skip}
      href={`#${MAIN_ID}`}
      onClick={(e) => {
        // Moves the focus without a hash in the address: a hash there would enter the shared links.
        e.preventDefault()
        document.getElementById(MAIN_ID)?.focus()
      }}
    >
      {T.t('nav.skip')}
    </a>
  )
}
