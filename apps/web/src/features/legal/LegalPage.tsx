// Legal page in the requested language: simple header, the text generated from the config and the footer.
import type { Metadata } from 'next'
import { CATALOG } from '@/lib/catalog'
import { driveShareOn } from '@/lib/config'
import { RAW_CONFIG, publicConfig } from '@/lib/data.server'
import { longDate } from '@/lib/format'
import { PAGE_ORDER, PAGES, type LegalPage as LegalPageId } from '@/lib/pages'
import { CubeParts } from '@/components/Logo'
import { BackToTop } from '../layout/BackToTop'
import { UI, type LegalConfig, type LegalContext, type GeneratedPage } from './common'
import { privacyPage } from './privacy'
import { securityPage } from './security'
import { termsPage } from './terms'
import { transparencyPage } from './transparency'
import s from './LegalLayout.module.css'

type Lang = 'pt' | 'en'
const GENERATORS: Record<LegalPageId, (ctx: LegalContext) => GeneratedPage> = {
  terms: termsPage,
  privacy: privacyPage,
  transparency: transparencyPage,
  security: securityPage,
}
const CFG = RAW_CONFIG as LegalConfig
const PARTS = { top: '', left: '', right: '', f1: '', f2: '' }

const DRIVE_SHARE = driveShareOn(publicConfig())

const buildPage = (page: LegalPageId, lang: Lang) => GENERATORS[page]({ cfg: CFG, lang, driveShare: DRIVE_SHARE })

export function legalMetadata(page: LegalPageId, lang: Lang): Metadata {
  const { title, description } = buildPage(page, lang)
  const url = String(CFG.marca.url || '').replace(/\/$/, '')
  const p = PAGES[page]
  return {
    title: `${title} · ${CFG.marca.nome}`,
    description: description,
    alternates: url ? { canonical: `${url}/${p[lang]}`, languages: { 'pt-BR': `${url}/${p.pt}`, en: `${url}/${p.en}`, 'x-default': `${url}/${p.pt}` } } : undefined,
    icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
  }
}

export function LegalPage({ page, lang }: { page: LegalPageId; lang: Lang }) {
  const ui = UI[lang]
  const other: Lang = lang === 'en' ? 'pt' : 'en'
  const { title, body } = buildPage(page, lang)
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
              <a key={p} href={`/${PAGES[p][lang]}`} aria-current={p === page ? 'page' : undefined}>
                {ui.nav[i]}
              </a>
            ))}
            <a className={s.language} href={`/${PAGES[page][other]}`} hrefLang={ui.other.hreflang} lang={ui.other.lang}>
              {ui.other.name}
            </a>
          </nav>
        </header>
        <main>
          <h1 className={s.title}>{title}</h1>
          <p className={s.muted}>{ui.updated(longDate(CATALOG.atualizadoEm, lang))}</p>
          <div className={s.body} dangerouslySetInnerHTML={{ __html: body }} />
        </main>
        <footer className={s.footer}>{ui.footer(CFG.marca.nome)}</footer>
      </div>
      <BackToTop lang={lang} />
    </div>
  )
}
