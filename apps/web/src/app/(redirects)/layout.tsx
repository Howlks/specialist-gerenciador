// Root of the redirect pages left at the old Portuguese addresses (site/routes-and-static-export.md R18).
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '../globals.css'
import { CSP_SITE } from '@/lib/csp'
import { publicConfig } from '@/lib/data.server'

const url = publicConfig().marca.url

export const metadata: Metadata = {
  metadataBase: url ? new URL(url) : undefined,
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
      </head>
      <body>{children}</body>
    </html>
  )
}
