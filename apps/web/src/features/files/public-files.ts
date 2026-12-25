// Public files generated at build: robots.txt, sitemap.xml, llms.txt, security.txt and CNAME.
import { EXAMPLES, exampleHref } from '@/features/examples/examples'
import { AI_LIMITS, aiSentence } from '@specialist-agent/core/ais'
import { ITEMS, PACKS } from '@/lib/catalog'
import { PAGE_ORDER, PAGES } from '@/lib/pages'
import { CREATOR_PAGES } from '@/features/community/creator-pages'
import { installCommand } from '@/features/app/links'
import { CALCULATOR_ROUTE, CREATE_SKILL_ROUTE, creatorRoute, itemRoute, NEWSLETTER_ROUTE, newsletterRoute, packRoute, REPORT_ROUTE, reportRoute, routeAlternates, SITE_ROUTES } from '@/lib/seo'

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

/**
 * Each address carries the other languages as alternates. `weeks` is the published newsletters, as in `2026-W50`, and
 * `quarters` the published ecosystem reports, as in `2026-Q4`.
 */
export function sitemapXml(url: string, data: string, weeks: readonly string[] = [], quarters: readonly string[] = []): string {
  const u = clean(url)
  if (!u) return ''
  // Both addresses of a page, with the same alternates as each page's HTML (routeMetadata).
  const group = (r: string): Group => {
    const a = routeAlternates(r)
    return { x: a['x-default'], pt: a['pt-BR'], en: a.en, locs: [r, a['pt-BR']] }
  }
  const groups: Group[] = [
    group('/'),
    ...SITE_ROUTES.map((r) => group(r)),
    ...PAGE_ORDER.map((p) => ({ x: `/${PAGES[p].pt}`, pt: `/${PAGES[p].pt}`, en: `/${PAGES[p].en}`, locs: [`/${PAGES[p].pt}`, `/${PAGES[p].en}`] })),
    // The example pages pick their language like the site: ?lang=, then the saved choice, then the browser.
    ...EXAMPLES.map((x) => ({ x: exampleHref(x.slug), pt: exampleHref(x.slug, 'pt'), en: exampleHref(x.slug, 'en'), locs: [exampleHref(x.slug)] })),
    // One page per catalog item (item-page.md R4).
    ...ITEMS.map((m) => group(itemRoute(m.id))),
    // One page per official pack (pack-page.md R12).
    ...PACKS.map((p) => group(packRoute(p.id))),
    // One page per creator of the catalog videos (creator-page.md R4).
    ...CREATOR_PAGES.map((c) => group(creatorRoute(c.slug))),
    // The newsletter list and one page per issue, only once there is an issue (newsletter.md R8).
    ...(weeks.length ? [NEWSLETTER_ROUTE, ...weeks.map(newsletterRoute)] : []).map((r) => group(r)),
    // The ecosystem reports, only once one is published (ecosystem-report.md R7).
    ...(quarters.length ? [REPORT_ROUTE, ...quarters.map(reportRoute)] : []).map((r) => group(r)),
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

type LlmsBrand = { name: string; slogan: string; sloganEn: string; url: string }

/** The connector command of the home page's third step (home-page.md R19); a test keeps the two the same. */
export const LLMS_CONNECT_COMMAND = 'claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp'

/** The opening of llms.txt and llms-full.txt: the title, the slogan, what the product is in English and in Portuguese. */
function llmsIntro(brand: LlmsBrand): string[] {
  const name = oneLine(brand.name)
  const summary = oneLine(brand.sloganEn || brand.slogan)
  return [
    `# ${name}`,
    '',
    ...(summary ? [`> ${summary}`, ''] : []),
    `${name} is a free, open source package manager for AI coding agents (${aiSentence('en')}). It installs ready-made packs of skills, plugins, MCP servers, mods and local AI apps from their authors' GitHub repositories, with a plan to confirm before anything runs, and later updates, turns off or removes them. ${AI_LIMITS.en} Every catalog item shows its source, license and the result of a security scan. The site is in English and Portuguese.`,
    '',
    `Em português: o ${name} é um gerenciador de pacotes para agentes de IA, grátis e de código aberto. Instala packs prontos de skills, plugins, servidores MCP, mods e programas de IA nos agentes ${aiSentence('pt')}, com um plano para você confirmar antes. ${AI_LIMITS.pt}`,
    '',
  ]
}

/**
 * `/llms.txt` (llmstxt.org): a short, plain map of the site for AI assistants. Facts and links only, in English with
 * one paragraph in Portuguese; absolute links with `brand.url`, root-relative without it. `manager`: the manager's
 * install commands, only once its package is published (site/seo.md R19).
 */
export function llmsTxt(brand: LlmsBrand, packs: readonly LlmsPack[], { manager = false }: { manager?: boolean } = {}): string {
  const u = clean(brand.url)
  const link = (path: string) => u + path
  const lines = [
    ...llmsIntro(brand),
    '## Install',
    '',
    `- Claude Code: \`${LLMS_CONNECT_COMMAND}\` turns on the connector, then ask in the chat`,
    '- The other AIs, or any agent that takes MCP: the connector command is `npx -y specialist-agent mcp`',
    ...(manager ? [`- The manager on Windows (PowerShell): \`${installCommand('win', u)}\``, `- The manager on macOS or Linux: \`${installCommand('mac', u)}\``] : []),
    '',
    '## Site',
    '',
    `- [Explore the catalog](${link('/explore')}): search and filter every item`,
    `- [Packs](${link('/packs')}): ready-made sets of items for one goal`,
    `- [How it works](${link('/how-it-works')}): install, the manager window and what runs on the computer`,
    `- [Create a skill](${link(CREATE_SKILL_ROUTE)}): write a SKILL.md in the browser`,
    `- [Profit calculator](${link(CALCULATOR_ROUTE)}): the profit of a sale on Shopee and Mercado Livre in Brazil, with the official rates (in Portuguese and English)`,
    `- [Security](${link('/security')}): how items are scanned and reviewed`,
    `- [News](${link('/news')}): what changed in the catalog`,
    '',
    '## Data',
    '',
    `- [llms-full.txt](${link('/llms-full.txt')}): every pack and every item in plain text`,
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

interface LlmsItem {
  id: string
  name: string
  repo: string
  kind: string
  what?: unknown
  sub?: unknown
  en?: unknown
  gh?: { license?: string | null } | null
}

/**
 * `/llms-full.txt`: the same opening as llms.txt, then every official pack with its goal and items, then every catalog
 * item with its type, what it does, source and license, in English with the Portuguese fallback (site/seo.md R21).
 * `date` is the catalog's `updatedAt`.
 */
export function llmsFullTxt(brand: LlmsBrand, packs: readonly (LlmsPack & { mods?: readonly string[] })[], items: readonly LlmsItem[], date: string): string {
  const u = clean(brand.url)
  const link = (path: string) => u + path
  const byId = new Map(items.map((m) => [m.id, m]))
  const itemName = (m: LlmsItem) => oneLine(field(m.en, 'name') || m.name)
  const lines = [
    ...llmsIntro(brand),
    `Every official pack with its items, then every catalog item. The same data as [catalog.json](${link('/catalog.json')})${date ? `, updated ${oneLine(date)}` : ''}.`,
    '',
    '## Packs',
    '',
    ...packs.flatMap((p) => {
      const goal = oneLine(field(p.en, 'goal') || field(p, 'goal'))
      const members = (p.mods || []).flatMap((id) => {
        const m = byId.get(id)
        return m ? [`[${itemName(m)}](${link(itemRoute(m.id))})`] : []
      })
      return [`### [${oneLine(field(p.en, 'name') || p.name)}](${link(packRoute(p.id))})`, '', ...(goal ? [goal, ''] : []), ...(members.length ? [`Items: ${members.join(', ')}`, ''] : [])]
    }),
    '## Items',
    '',
    ...items.flatMap((m) => {
      const what = oneLine(field(m.en, 'what') || field(m, 'what') || field(m.en, 'sub') || field(m, 'sub'))
      const license = m.gh?.license && m.gh.license !== 'NOASSERTION' ? oneLine(m.gh.license) : 'not stated'
      return [
        `### [${itemName(m)}](${link(itemRoute(m.id))})`,
        '',
        ...(what ? [what, ''] : []),
        `- Type: ${oneLine(m.kind)}`,
        `- Source: https://github.com/${oneLine(m.repo)}`,
        `- License: ${license}`,
        '',
      ]
    }),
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
