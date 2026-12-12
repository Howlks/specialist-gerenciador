// Public files generated at build: robots.txt, sitemap.xml, llms.txt, security.txt and CNAME.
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

interface LlmsPack {
  id: string
  name: string
  goal?: unknown
  en?: unknown
}

const field = (o: unknown, k: string) => (o && typeof o === 'object' && typeof (o as Record<string, unknown>)[k] === 'string' ? ((o as Record<string, string>)[k] || '').trim() : '')
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * `/llms.txt` (llmstxt.org): a short, plain map of the site for AI assistants. Facts and links only, in English;
 * absolute links with `marca.url`, root-relative without it.
 */
export function llmsTxt(marca: { nome: string; slogan: string; sloganEn: string; url: string }, packs: readonly LlmsPack[]): string {
  const u = clean(marca.url)
  const link = (path: string) => u + path
  const summary = oneLine(marca.sloganEn || marca.slogan)
  const lines = [
    `# ${oneLine(marca.nome)}`,
    '',
    ...(summary ? [`> ${summary}`, ''] : []),
    `${oneLine(marca.nome)} is a free, open source manager for AI coding tools (Claude Code, Cursor and Codex). It installs ready-made packs of mods, skills, plugins and programs from their authors' GitHub repositories, with a plan to confirm before anything runs. Every catalog item shows its source, license and the result of a security scan. The site is in English and Portuguese.`,
    '',
    '## Site',
    '',
    `- [Explore the catalog](${link('/explore')}): search and filter every item`,
    `- [Packs](${link('/packs')}): ready-made sets of items for one goal`,
    `- [How it works](${link('/how-it-works')}): install, the manager window and what runs on the computer`,
    `- [Security](${link('/security')}): how items are scanned and reviewed`,
    `- [News](${link('/news')}): what changed in the catalog`,
    '',
    '## Data',
    '',
    `- [catalog.json](${link('/catalog.json')}): the full public catalog`,
    `- [Catalog changes feed](${link('/feed.xml')}): RSS`,
    '',
    '## Source',
    '',
    '- [GitHub repository](https://github.com/Howlks/specialist-gerenciador): code, catalog data and the rules of each feature',
    '- [npm package](https://www.npmjs.com/package/specialist-agent): the manager and the command line, `specialist-agent`',
    '',
    '## Packs',
    '',
    ...packs.map((p) => {
      const name = oneLine(field(p.en, 'name') || p.name)
      const goal = oneLine(field(p.en, 'goal') || field(p, 'goal'))
      return `- [${name}](${link(packRoute(p.id))})${goal ? `: ${goal}` : ''}`
    }),
    '',
  ]
  return lines.join('\n')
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
