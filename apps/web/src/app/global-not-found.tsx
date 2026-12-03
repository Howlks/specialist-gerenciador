// 404 page (GitHub Pages serves 404.html for addresses that do not exist).
import type { Metadata } from 'next'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import './globals.css'
import s from './not-found.module.css'
import { CSP_SITE } from '@/lib/csp'
import { publicConfig } from '@/lib/data.server'

export const metadata: Metadata = { title: `Página não encontrada · Page not found · ${publicConfig().marca.nome}` }

export default function GlobalNotFound() {
  return (
    <html lang="pt-BR">
      <head>
        <meta httpEquiv="Content-Security-Policy" content={CSP_SITE} />
      </head>
      <body>
        <main className={s.pagina}>
          <h1>Página não encontrada</h1>
          <p lang="en">Page not found.</p>
          <p>
            <a href="/">Voltar ao início</a> · <a href="/?lang=en" lang="en">Go to the home page</a>
          </p>
        </main>
      </body>
    </html>
  )
}
