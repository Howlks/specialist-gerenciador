// The page left at an old Portuguese address (site/routes-and-static-export.md R18). GitHub Pages has no server
// redirects, so the page itself sends the visitor on: a script that keeps the query and the hash, a meta refresh for
// when the script does not run, and a visible link. It is noindex, and its canonical is the new address.
import type { Metadata } from 'next'
import s from '@/app/not-found.module.css'
import { publicConfig } from '@/lib/data.server'
import { REDIRECTS, type OldRoute } from '@/lib/redirects'

/** Goes to the new address keeping ?query and #hash: the old address with "?item=x#y" becomes "/explore?item=x#y". */
export const redirectScript = (to: string) => `location.replace(${JSON.stringify(to)}+location.search+location.hash)`

export function redirectMetadata(from: OldRoute): Metadata {
  const { marca } = publicConfig()
  return {
    title: `Página movida · Page moved · ${marca.nome}`,
    robots: { index: false, follow: true },
    // Absolute through the layout's metadataBase; without marca.url there is no canonical, as on the other pages.
    alternates: marca.url ? { canonical: REDIRECTS[from] } : undefined,
  }
}

export function RedirectPage({ from }: { from: OldRoute }) {
  const to = REDIRECTS[from]
  return (
    <main className={s.pagina}>
      {/* React places the meta in <head>. The script runs while the page is read, before the refresh. */}
      <meta httpEquiv="refresh" content={`0; url=${to}`} />
      <script dangerouslySetInnerHTML={{ __html: redirectScript(to) }} />
      <h1>Esta página mudou de endereço</h1>
      <p lang="en">This page has moved.</p>
      <p>
        <a href={to}>{to}</a>
      </p>
    </main>
  )
}
