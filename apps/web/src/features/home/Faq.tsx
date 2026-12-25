'use client'
// Frequently asked questions on the home page: short answers, each with the page that says more.
import Link from '@/components/SiteLink'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink, type LegalPage } from '@/lib/pages'
import type { Key } from '@/lib/i18n/texts'
import { Section } from '@/components/Section'
import s from './Faq.module.css'

interface Question {
  q: Key
  a: Key
  /** A site page, or a legal page (static HTML in each language, opened with a plain link). */
  link?: { href?: string; legal?: LegalPage; label: Key }
}

export const QUESTIONS: readonly Question[] = [
  { q: 'faq.freeQ', a: 'faq.freeA', link: { href: '/support', label: 'faq.freeL' } },
  { q: 'faq.changeQ', a: 'faq.changeA', link: { href: '/how-it-works', label: 'faq.changeL' } },
  { q: 'faq.aisQ', a: 'faq.aisA', link: { href: '/explore', label: 'faq.aisL' } },
  { q: 'faq.sealQ', a: 'faq.sealA', link: { legal: 'security', label: 'faq.sealL' } },
  { q: 'faq.undoQ', a: 'faq.undoA' },
  { q: 'faq.dataQ', a: 'faq.dataA', link: { legal: 'privacy', label: 'faq.dataL' } },
  { q: 'faq.whoQ', a: 'faq.whoA', link: { legal: 'transparency', label: 'faq.whoL' } },
]

export function Faq() {
  const T = useT()
  return (
    <Section id="homeFaq" title={T.t('faq.h')}>
      <div className={s.list}>
        {QUESTIONS.map((x) => (
          <details key={x.q} className={s.item}>
            <summary>{T.t(x.q)}</summary>
            <p>{T.t(x.a)}</p>
            {x.link?.legal && (
              <a className="link" href={legalLink(x.link.legal, T.lang)}>
                {T.t(x.link.label)}
              </a>
            )}
            {x.link?.href && (
              <Link className="link" href={x.link.href}>
                {T.t(x.link.label)}
              </Link>
            )}
          </details>
        ))}
      </div>
    </Section>
  )
}
