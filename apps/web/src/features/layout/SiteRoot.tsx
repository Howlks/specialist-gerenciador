// The root of the pages of the site, in English at `/` and in Portuguese under `/pt` (site/language.md R4, R17): the two
// root layouts, app/(site) and app/(site-pt), only pass their language.
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Frame } from './Frame'
import { Analytics } from '@/features/analytics/Analytics'
import { filterWaitScript } from '@/features/explore/filter-script'
import { noticeScript } from './notice-script'
import { phoneScript } from './phone-script'
import { CSP_SITE } from '@/lib/csp'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { languageScript, portugueseScript } from '@/lib/i18n/language-script'
import { ECOSYSTEM_REPORTS } from '@/lib/ecosystem.server'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { homeTitle, jsonLd, NEWSLETTER_FEED, routeMetadata, siteJsonLd, sloganOf } from '@/lib/seo'

const config = publicConfig()
const url = config.brand.url

export const siteMetadata = (lang: Language): Metadata => ({
  metadataBase: url ? new URL(url) : undefined,
  // The home page says what the product is; every other page is `<page> · <brand>` (site/seo.md R1).
  title: { default: homeTitle(config.brand, lang), template: `%s · ${config.brand.name}` },
  description: sloganOf(config.brand, lang),
  // The home page's; each route page replaces them with its own (routeMetadata).
  ...routeMetadata(config.brand, '/', undefined, undefined, undefined, lang),
  twitter: { card: 'summary_large_image' },
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
})

export const siteViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f3f0' },
    { media: '(prefers-color-scheme: dark)', color: '#121417' },
  ],
}

export function SiteRoot({ lang, children }: { lang: Language; children: ReactNode }) {
  // The product and the site, with its catalog search (site/seo.md R4, R5).
  const structuredData = jsonLd(siteJsonLd(config.brand, config.github.repo, config.npm.version, lang))
  return (
    // At `/` the HTML is in English; the script before the first paint and React switch it to Portuguese when the
    // visitor's language is Portuguese (site/language.md R4, R5). Under /pt it is Portuguese from the start (R17).
    <html lang={lang === 'pt' ? 'pt-BR' : 'en'} suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
        <script dangerouslySetInnerHTML={{ __html: lang === 'pt' ? portugueseScript() : languageScript() }} />
        <script dangerouslySetInnerHTML={{ __html: filterWaitScript() }} />
        <script dangerouslySetInnerHTML={{ __html: noticeScript() }} />
        <script dangerouslySetInnerHTML={{ __html: phoneScript() }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
        {/* The plain-text map for AI assistants, with the full catalog in llms-full.txt (site/seo.md R19, R21). */}
        <link rel="alternate" type="text/plain" title="llms.txt" href="/llms.txt" />
        {/* The catalog changes feed (operations/catalog-changes-feed.md R12). */}
        <link rel="alternate" type="application/rss+xml" title={`${config.brand.name} · Mudanças no catálogo`} href="/feed.xml" />
        {/* The newsletter feed, once there is an issue to read (site/newsletter.md R12). */}
        {NEWSLETTERS.length > 0 && <link rel="alternate" type="application/rss+xml" title={`${config.brand.name} · Newsletter`} href={NEWSLETTER_FEED} />}
      </head>
      <body>
        <Frame config={config} initialNow={Date.now()} address={lang === 'pt' ? 'pt' : ''} newsletter={NEWSLETTERS.length > 0} report={ECOSYSTEM_REPORTS.length > 0}>
          {children}
        </Frame>
        <Analytics config={config.analytics} />
      </body>
    </html>
  )
}
