// Arquivos públicos gerados no build: robots.txt, sitemap.xml, security.txt e CNAME.
import { ORDEM_PAGINAS, PAGINAS } from '@/lib/paginas'

const limpa = (url: string) => String(url || '').replace(/\/$/, '')

export function robotsTxt(url: string): string {
  const u = limpa(url)
  return u ? `User-agent: *\nAllow: /\nSitemap: ${u}/sitemap.xml\n` : 'User-agent: *\nAllow: /\n'
}

interface Grupo {
  x: string
  pt: string
  en: string
  locs: string[]
}

/** Cada endereço leva os outros idiomas como alternativos. */
export function sitemapXml(url: string, data: string): string {
  const u = limpa(url)
  if (!u) return ''
  const rotas = ['/explorar', '/packs', '/setup', '/como-funciona', '/apoie', '/selo']
  const grupos: Grupo[] = [
    { x: '/', pt: '/?lang=pt', en: '/?lang=en', locs: ['/', '/?lang=pt', '/?lang=en'] },
    ...rotas.map((r) => ({ x: r, pt: `${r}?lang=pt`, en: `${r}?lang=en`, locs: [r] })),
    ...ORDEM_PAGINAS.map((p) => ({ x: `/${PAGINAS[p].pt}`, pt: `/${PAGINAS[p].pt}`, en: `/${PAGINAS[p].en}`, locs: [`/${PAGINAS[p].pt}`, `/${PAGINAS[p].en}`] })),
  ]
  const esc = (s: string) => s.replace(/&/g, '&amp;')
  const entradas = grupos.flatMap((g) =>
    g.locs.map(
      (loc) =>
        `  <url><loc>${esc(u + loc)}</loc><lastmod>${data}</lastmod>\n` +
        `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${esc(u + g.pt)}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="en" href="${esc(u + g.en)}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(u + g.x)}"/>\n` +
        `  </url>`,
    ),
  )
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entradas.join('\n')}\n</urlset>\n`
}

/** Domínio próprio para o GitHub Pages; vazio em *.github.io e no computador. */
export function cname(url: string): string {
  try {
    const host = new URL(url).hostname
    return host && !/\.github\.io$/.test(host) && !/^(localhost|127\.0\.0\.1)$/.test(host) ? `${host}\n` : ''
  } catch {
    return ''
  }
}

export const resposta = (corpo: string, tipo: string) => new Response(corpo, { headers: { 'content-type': tipo } })
