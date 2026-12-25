// Legal page in the requested language: simple header, the text generated from the config and the footer.
import type { Metadata } from 'next'
import { CATALOG } from '@/lib/catalog'
import { driveShareOn } from '@/lib/config'
import { RAW_CONFIG, publicConfig } from '@/lib/data.server'
import { longDate } from '@/lib/format'
import { PAGES, type LegalPage as LegalPageId } from '@/lib/pages'
import { DEFAULT_IMAGE } from '@/lib/seo'
import { UI, type LegalConfig, type LegalContext, type GeneratedPage } from './common'
import { LegalShell } from './LegalShell'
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

const DRIVE_SHARE = driveShareOn(publicConfig())

const buildPage = (page: LegalPageId, lang: Lang) => GENERATORS[page]({ cfg: CFG, lang, driveShare: DRIVE_SHARE })

export function legalMetadata(page: LegalPageId, lang: Lang): Metadata {
  const { title, description } = buildPage(page, lang)
  const url = String(CFG.brand.url || '').replace(/\/$/, '')
  const p = PAGES[page]
  const full = `${title} · ${CFG.brand.name}`
  return {
    ...(url ? { metadataBase: new URL(url) } : {}),
    title: full,
    description,
    // The site's share image: without one, a link to a legal page shows with no picture (site/legal-pages.md R30).
    openGraph: { type: 'website', siteName: CFG.brand.name, title: full, description, url: url ? `/${p[lang]}` : undefined, images: [DEFAULT_IMAGE], locale: lang === 'en' ? 'en_US' : 'pt_BR', alternateLocale: [lang === 'en' ? 'pt_BR' : 'en_US'] },
    twitter: { card: 'summary_large_image' },
    alternates: url ? { canonical: `${url}/${p[lang]}`, languages: { 'pt-BR': `${url}/${p.pt}`, en: `${url}/${p.en}`, 'x-default': `${url}/${p.pt}` } } : undefined,
    icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
  }
}

export function LegalPage({ page, lang }: { page: LegalPageId; lang: Lang }) {
  const ui = UI[lang]
  const other: Lang = lang === 'en' ? 'pt' : 'en'
  const { title, body } = buildPage(page, lang)
  return (
    <LegalShell lang={lang} current={page} otherHref={`/${PAGES[page][other]}`} brand={CFG.brand.name}>
      <h1 className={s.title}>{title}</h1>
      <p className={s.muted}>{ui.updated(longDate(CATALOG.updatedAt, lang))}</p>
      <div className={s.body} dangerouslySetInnerHTML={{ __html: body }} />
    </LegalShell>
  )
}
