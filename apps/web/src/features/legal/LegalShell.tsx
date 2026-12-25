// The frame of the legal pages and of the item report (site/security-and-seals.md R20): the header with the brand, the
// legal pages and the link to the other language, the content and the footer.
import type { ReactNode } from 'react'
import { PAGE_ORDER, PAGES, type LegalPage } from '@/lib/pages'
import { CubeParts } from '@/components/CubeParts'
import { TEXTS } from '@/lib/i18n/texts'
import { TopButton } from '../layout/TopButton'
import { UI } from './common'
import s from './LegalLayout.module.css'

const PARTS = { top: '', left: '', right: '', f1: '', f2: '' }

export function LegalShell({ lang, current, otherHref, brand, children }: { lang: 'pt' | 'en'; current?: LegalPage; otherHref: string; brand: string; children: ReactNode }) {
  const ui = UI[lang]
  return (
    <div className={s.page}>
      <div className={s.wrap}>
        <header className={s.top}>
          <a className={s.brand} href={ui.home}>
            <svg viewBox="5 10.9 54 54" aria-hidden="true">
              <CubeParts cls={PARTS} />
            </svg>
            <span>
              Specialist <b>Agent</b>
            </span>
          </a>
          <nav className={s.nav}>
            {PAGE_ORDER.map((p, i) => (
              <a key={p} href={`/${PAGES[p][lang]}`} aria-current={p === current ? 'page' : undefined}>
                {ui.nav[i]}
              </a>
            ))}
            <a className={s.language} href={otherHref} hrefLang={ui.other.hreflang} lang={ui.other.lang}>
              {ui.other.name}
            </a>
          </nav>
        </header>
        <main>{children}</main>
        <footer className={s.footer}>{ui.footer(brand)}</footer>
      </div>
      <TopButton label={TEXTS['ui.backToTop'][lang === 'en' ? 1 : 0]} />
    </div>
  )
}
