// Root of the legal pages: each language has its own <html lang>.
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '@/app/globals.css'
import { CSP_SITE } from '@/lib/csp'

export function LegalRoot({ lang, children }: { lang: 'pt-BR' | 'en'; children: ReactNode }) {
  return (
    <html lang={lang}>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
      </head>
      <body>{children}</body>
    </html>
  )
}
