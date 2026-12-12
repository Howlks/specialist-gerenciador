// Public files generated at build: robots.txt, sitemap.xml, security.txt and CNAME.
import { EXAMPLES, exampleHref } from '@/features/examples/examples'
import { ITEMS, PACKS } from '@/lib/catalog'
import { PAGE_ORDER, PAGES } from '@/lib/pages'
import { CREATOR_PAGES } from '@/features/community/creator-pages'
import { creatorRoute, itemRoute, NEWSLETTER_ROUTE, newsletterRoute, packRoute, routeAlternates, SITE_ROUTES } from '@/lib/seo'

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

/** Each address carries the other languages as alternates. `weeks` is the published newsletters, as in `2026-W50`. */
export function sitemapXml(url: string, data: string, weeks: readonly string[] = []): string {
  const u = clean(url)
  if (!u) return ''
  // The same alternates as each page's HTML (routeMetadata).
  const group = (r: string, locs: string[]): Group => {
    const a = routeAlternates(r)
    return { x: a['x-default'], pt: a['pt-BR'], en: a.en, locs }
  }
  const groups: Group[] = [
    group('/', ['/', '/?lang=pt', '/?lang=en']),
    ...SITE_ROUTES.map((r) => group(r, [r])),
    ...PAGE_ORDER.map((p) => ({ x: `/${PAGES[p].pt}`, pt: `/${PAGES[p].pt}`, en: `/${PAGES[p].en}`, locs: [`/${PAGES[p].pt}`, `/${PAGES[p].en}`] })),
    // The example pages pick their language like the site: ?lang=, then the saved choice, then the browser.
    ...EXAMPLES.map((x) => ({ x: exampleHref(x.slug), pt: exampleHref(x.slug, 'pt'), en: exampleHref(x.slug, 'en'), locs: [exampleHref(x.slug)] })),
    // One page per catalog item (item-page.md R4).
    ...ITEMS.map((m) => group(itemRoute(m.id), [itemRoute(m.id)])),
    // One page per official pack (pack-page.md R12).
    ...PACKS.map((p) => group(packRoute(p.id), [packRoute(p.id)])),
    // One page per creator of the catalog videos (creator-page.md R4).
    ...CREATOR_PAGES.map((c) => group(creatorRoute(c.slug), [creatorRoute(c.slug)])),
    // The newsletter list and one page per issue, only once there is an issue (newsletter.md R8).
    ...(weeks.length ? [NEWSLETTER_ROUTE, ...weeks.map(newsletterRoute)] : []).map((r) => group(r, [r])),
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
