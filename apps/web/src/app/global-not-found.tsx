// Página 404 (o GitHub Pages serve o 404.html para endereços que não existem).
import type { Metadata } from 'next'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import './globals.css'
import s from './nao-encontrada.module.css'

export const metadata: Metadata = { title: 'Página não encontrada · Page not found · Specialist Agent' }

export default function GlobalNotFound() {
  return (
    <html lang="pt-BR">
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
