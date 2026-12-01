// Public files generated at build: robots.txt, sitemap.xml, security.txt and CNAME.
import { PAGE_ORDER, PAGINAS } from '@/lib/pages'

const clean = (url: string) => String(url || '').replace(/\/$/, '')

export function robotsTxt(url: string): string {
  const u = clean(url)
  return u ? `User-agent: *\nAllow: /\nSitemap: ${u}/sitemap.xml\n` : 'User-agent: *\nAllow: /\n'
}

interface Group {
  x: string
  pt: string
  en: string
  locs: string[]
}

/** Each address carries the other languages as alternates. */
export function sitemapXml(url: string, data: string): string {
  const u = clean(url)
  if (!u) return ''
  const routes = ['/explorar', '/packs', '/setup', '/como-funciona', '/apoie', '/selo']
  const groups: Group[] = [
    { x: '/', pt: '/?lang=pt', en: '/?lang=en', locs: ['/', '/?lang=pt', '/?lang=en'] },
    ...routes.map((r) => ({ x: r, pt: `${r}?lang=pt`, en: `${r}?lang=en`, locs: [r] })),
    ...PAGE_ORDER.map((p) => ({ x: `/${PAGINAS[p].pt}`, pt: `/${PAGINAS[p].pt}`, en: `/${PAGINAS[p].en}`, locs: [`/${PAGINAS[p].pt}`, `/${PAGINAS[p].en}`] })),
  ]
  const esc = (s: string) => s.replace(/&/g, '&amp;')
  const entries = groups.flatMap((g) =>
    g.locs.map(
      (loc) =>
        `  <url><loc>${esc(u + loc)}</loc><lastmod>${data}</lastmod>\n` +
        `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${esc(u + g.pt)}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="en" href="${esc(u + g.en)}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(u + g.x)}"/>\n` +
        `  </url>`,
    ),
  )
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`
}

/** Custom domain for GitHub Pages; empty on *.github.io and on the computer. */
export function cname(url: string): string {
  try {
    const host = new URL(url).hostname
    return host && !/\.github\.io$/.test(host) && !/^(localhost|127\.0\.0\.1)$/.test(host) ? `${host}\n` : ''
  } catch {
    return ''
  }
}

export const response = (body: string, type: string) => new Response(body, { headers: { 'content-type': type } })
