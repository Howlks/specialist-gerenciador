import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '../globals.css'
import { Moldura } from '@/features/layout/Moldura'
import { Analytics } from '@/features/analytics/Analytics'
import { CSP_SITE } from '@/lib/csp'
import { configPublica } from '@/lib/dados.server'
import { scriptIdioma } from '@/lib/i18n/script-idioma'

const config = configPublica()
const url = config.marca.url

export const metadata: Metadata = {
  metadataBase: url ? new URL(url) : undefined,
  title: { default: config.marca.nome, template: `%s · ${config.marca.nome}` },
  description: config.marca.slogan,
  alternates: url ? { canonical: '/', languages: { 'pt-BR': '/?lang=pt', en: '/?lang=en', 'x-default': '/' } } : undefined,
  openGraph: {
    type: 'website',
    siteName: config.marca.nome,
    title: config.marca.nome,
    description: config.marca.slogan,
    url: url ? '/' : undefined,
    images: ['/og.png'],
    locale: 'pt_BR',
    alternateLocale: ['en_US'],
  },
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
  description: config.marca.slogan,
  url: url || undefined,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Windows, macOS, Linux',
  inLanguage: ['pt-BR', 'en'],
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
}).replace(/</g, '\\u003c')

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
        <script dangerouslySetInnerHTML={{ __html: scriptIdioma() }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      </head>
      <body>
        <Moldura config={config} agoraInicial={Date.now()}>
          {children}
        </Moldura>
        <Analytics config={config.analytics} />
      </body>
    </html>
  )
}
