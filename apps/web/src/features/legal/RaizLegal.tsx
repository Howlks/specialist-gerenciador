// Raiz das páginas legais: cada idioma tem o seu <html lang>.
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '@/app/globals.css'

export function RaizLegal({ lang, children }: { lang: 'pt-BR' | 'en'; children: ReactNode }) {
  return (
    <html lang={lang}>
      <body>{children}</body>
    </html>
  )
}
