'use client'
// "Back to top" on every page: a small round button that shows after about one screen of scroll.
// Where it fits in the margin beside the content it stays; on a narrower screen, where it would sit over the content,
// it shows only while scrolling up or at the end of the page, so it never covers what is being read.
// It scrolls to the top (instantly with reduced motion) and moves the focus to the page heading, so the keyboard lands there too.
import { useEffect, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { TEXTS } from '@/lib/i18n/texts'
import { Icon } from '@/components/Icon'
import s from './BackToTop.module.css'

/** Wide enough for the button to sit in the margin beside the content (1240 px column, 16 px gutters, 56 px for the button). */
const ROOM = '(min-width:1384px)'

/** Where the focus lands: the page heading or, without one, the main area. */
function focusTop() {
  const target = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main')
  if (!target) return
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1')
    target.classList.add(s.landing)
  }
  target.focus({ preventScroll: true })
}

/** `lang`: the legal pages, which have their own language per address and no language provider. */
export function BackToTop({ lang }: { lang?: 'pt' | 'en' }) {
  const T = useT()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    let last = scrollY
    let up = false
    const check = () => {
      const y = scrollY
      if (Math.abs(y - last) > 4) {
        up = y < last
        last = y
      }
      const end = y + innerHeight >= document.documentElement.scrollHeight - 2
      setShown(y > innerHeight && (up || end || matchMedia(ROOM).matches))
    }
    check()
    addEventListener('scroll', check, { passive: true })
    addEventListener('resize', check)
    return () => {
      removeEventListener('scroll', check)
      removeEventListener('resize', check)
    }
  }, [])
  const up = () => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' })
    focusTop()
  }
  const label = lang ? TEXTS['ui.backToTop'][lang === 'en' ? 1 : 0] : T.t('ui.backToTop')
  return (
    <button
      type="button"
      className={s.top}
      data-shown={shown ? '' : undefined}
      aria-label={label}
      title={label}
      aria-hidden={shown ? undefined : true}
      tabIndex={shown ? undefined : -1}
      onClick={up}
    >
      <Icon name="up" />
    </button>
  )
}
