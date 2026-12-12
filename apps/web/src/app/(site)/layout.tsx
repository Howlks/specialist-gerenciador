import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '../globals.css'
import { Frame } from '@/features/layout/Frame'
import { Analytics } from '@/features/analytics/Analytics'
import { filterWaitScript } from '@/features/explore/filter-script'
import { noticeScript } from '@/features/layout/notice-script'
import { CSP_SITE } from '@/lib/csp'
import { publicConfig } from '@/lib/data.server'
import { languageScript } from '@/lib/i18n/language-script'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { NEWSLETTER_FEED, routeMetadata, sloganOf } from '@/lib/seo'

const config = publicConfig()
const url = config.marca.url

export const metadata: Metadata = {
  metadataBase: url ? new URL(url) : undefined,
  title: { default: config.marca.nome, template: `%s · ${config.marca.nome}` },
  description: sloganOf(config.marca),
  // The home page's; each route page replaces them with its own (routeMetadata).
  ...routeMetadata(config.marca, '/'),
  twitter: { card: 'summary_large_image' },
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f3f0' },
    { media: '(prefers-color-scheme: dark)', color: '#121417' },
  ],
}

const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: config.marca.nome,
  description: sloganOf(config.marca),
  url: url || undefined,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Windows, macOS, Linux',
  inLanguage: ['en', 'pt-BR'],
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
}).replace(/</g, '\\u003c')

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // The HTML is in English; the script before the first paint and React switch it to Portuguese when the visitor's
    // language is Portuguese (site/language.md R4, R5).
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
        <script dangerouslySetInnerHTML={{ __html: languageScript() }} />
        <script dangerouslySetInnerHTML={{ __html: filterWaitScript() }} />
        <script dangerouslySetInnerHTML={{ __html: noticeScript() }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
        {/* The catalog changes feed (operations/catalog-changes-feed.md R12). */}
        <link rel="alternate" type="application/rss+xml" title={`${config.marca.nome} · Mudanças no catálogo`} href="/feed.xml" />
        {/* The newsletter feed, once there is an issue to read (site/newsletter.md R12). */}
        {NEWSLETTERS.length > 0 && <link rel="alternate" type="application/rss+xml" title={`${config.marca.nome} · Newsletter`} href={NEWSLETTER_FEED} />}
      </head>
      <body>
        <Frame config={config} initialNow={Date.now()} newsletter={NEWSLETTERS.length > 0}>
          {children}
        </Frame>
        <Analytics config={config.analytics} />
      </body>
    </html>
  )
}
