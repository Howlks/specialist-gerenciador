// Metadata of each page of the (site) group: its own canonical, alternates and Open Graph (site/seo.md R3, R6, R7).
// Next replaces a page's `alternates` and `openGraph` whole instead of merging them with the layout's, so each page
// gets the full objects from here.
import type { Metadata } from 'next'
import { aiSentence } from '@specialist-agent/core/ais'
import type { Item, Pack } from '@/lib/catalog'
import type { PublicConfig } from '@/lib/config'
import type { Language } from '@/lib/i18n/detect'
import { TEXTS, type Key } from '@/lib/i18n/texts'
import { issueTitle, weekParts, type IssueSummary } from '@/lib/newsletter'
import { ptRoute } from './site-path'

/** The routes of the (site) group besides the home page, in sitemap order. */
export const SITE_ROUTES = ['/explore', '/packs', '/news', '/community', '/creators', '/profiles', '/setup', '/how-it-works', '/help', '/support', '/recommended', '/badge', '/create-skill', '/marketplace-calculator'] as const

/** The help page (site/help-page.md). */
export const HELP_ROUTE = '/help'

/** The page that writes a SKILL.md in the browser (site/create-skill-page.md). */
export const CREATE_SKILL_ROUTE = '/create-skill'

/** The recommended products (site/recommended.md R5). */
export const RECOMMENDED_ROUTE = '/recommended'

/** The profit calculator for Shopee and Mercado Livre sellers (site/marketplace-calculator.md). */
export const CALCULATOR_ROUTE = '/marketplace-calculator'

/** Alternate languages of a route: `/pt/<route>` in Portuguese, and the route itself in English and as `x-default` (the sitemap uses the same). */
export const routeAlternates = (route: string) => ({ 'pt-BR': ptRoute(route), en: route, 'x-default': route })

/** The address of a route in a language (site/language.md R17). */
const addressIn = (route: string, lang: Language) => (lang === 'pt' ? ptRoute(route) : route)

/** The address of an item's own page (site/item-page.md R1). */
export const itemRoute = (id: string) => `/items/${id}`

/** The address of a pack's own page (site/pack-page.md R1). */
export const packRoute = (id: string) => `/packs/${id}`

/** Everyone who takes part: the creators of the catalog videos and the contributors (site/creator-page.md R7). */
export const CREATORS_ROUTE = '/creators'

/** The address of a creator's own page (site/creator-page.md R1). */
export const creatorRoute = (slug: string) => `/creators/${slug}`

/** The list of published newsletters (site/newsletter.md R1). Out of SITE_ROUTES: it is in the sitemap only with an issue (R8). */
export const NEWSLETTER_ROUTE = '/newsletter'

/** The address of an issue's own page (site/newsletter.md R2). */
export const newsletterRoute = (week: string) => `${NEWSLETTER_ROUTE}/${week}`

/** The RSS feed of the published newsletters, a file and not a page (site/newsletter.md R10). */
export const NEWSLETTER_FEED = '/newsletter.xml'

/** The ecosystem reports (operations/ecosystem-report.md R7). Out of SITE_ROUTES: in the sitemap only with a published one. */
export const REPORT_ROUTE = '/report'
export const reportRoute = (quarter: string) => `${REPORT_ROUTE}/${quarter}`

/** The comparison page (site/compare-items.md R4). Out of SITE_ROUTES and noindex: its items come from the query, read in the browser. */
export const COMPARE_ROUTE = '/compare'

/** `/compare?items=a,b,c`: catalog ids need no escaping in a URL (site/compare-items.md R3). */
export const compareRoute = (ids: readonly string[]) => `${COMPARE_ROUTE}?items=${ids.map(encodeURIComponent).join(',')}`

/** The news page (site/news.md R1). */
export const NEWS_ROUTE = '/news'

/** The JSON Feed of the news page, a file and not a page (site/news.md R8). */
export const NEWS_FEED = '/feed.json'

/** The default share image; a page with an image of its own passes it to routeMetadata (site/pack-page.md R11). */
export const DEFAULT_IMAGE = '/og.png'

/** The pages people pass on, each with a share image of its own drawn at build time: /og/pages/<page>.png (site/share.md R10). */
export const PAGE_IMAGES = ['pack', 'setup', 'community', 'profiles', 'creators'] as const
export type ImagePage = (typeof PAGE_IMAGES)[number]
const pageImage = (route: string) => (PAGE_IMAGES.some((p) => route === `/${p}`) ? `/og/pages${route}.png` : DEFAULT_IMAGE)

/** The slogan in the language of the address; the Portuguese one when the config has no English slogan (site/language.md R10). */
export const sloganOf = (brand: PublicConfig['brand'], lang: Language = 'en') => (lang === 'en' && brand.sloganEn) || brand.slogan

/** A text of the dictionary for the generated HTML: English, or Portuguese under /pt (site/language.md R4, R17). */
export const pageTitle = (key: Key, lang: Language = 'en') => (lang === 'en' && TEXTS[key][1]) || TEXTS[key][0]

/** A catalog text in the language: English from the item's or pack's `en` block, falling back to Portuguese (site/language.md R10). */
const textOf = (o: Item | Pack, field: 'name' | 'what' | 'sub' | 'pitch' | 'goal', lang: Language): string => {
  const en = lang === 'en' && o.en?.[field]
  if (typeof en === 'string' && en.trim()) return en
  const pt = (o as unknown as Record<string, unknown>)[field]
  return typeof pt === 'string' ? pt : ''
}

/** What the product is, in the words people search with: the home page title and the structured data (site/seo.md R1, R4). */
export const CATEGORY = { en: 'Package manager for AI coding agents', pt: 'Gerenciador de pacotes para agentes de IA' } as const

/** The home page title: the brand and its category, so a search result says what the product is (site/seo.md R1). */
export const homeTitle = (brand: PublicConfig['brand'], lang: Language = 'en') => `${brand.name} · ${CATEGORY[lang]}`

/**
 * The description of each route of the (site) group that does not pass its own: one per page, in English, facts only,
 * so no two pages share the slogan (site/seo.md R2). `/news` and `/profiles` pass theirs.
 */
export const ROUTE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  '/explore': `Search skills and MCP servers for ${aiSentence('en', 3)}, Claude Code plugins and mods, and AI apps, with their source, license and scan result.`,
  '/packs': `One pack per goal, installed in one go: skills and MCP servers for ${aiSentence('en', 3)}, plus plugins and mods for Claude Code.`,
  '/community': 'Contributors, discussions, creator videos and community packs around Specialist Agent, the open source package manager for AI coding agents.',
  '/creators': 'The people around Specialist Agent: creators with videos about the projects in the catalog, and contributors of code, packs, profiles and tips.',
  '/pack': 'Someone shared an AI setup with you. See every item with its security scan result, then install it, copy it or start your own from it.',
  '/setup': 'Your setup: the skills, plugins and MCP servers you picked, checked against your PC, with the plan Specialist Agent runs to install them.',
  '/how-it-works': `How Specialist Agent installs packs for ${aiSentence('en', 3)}: pick, check your PC, confirm the plan, then update, turn off or remove.`,
  '/help': 'Help with Specialist Agent: the documentation, where to ask a question, how to report a bug or a security flaw, and fixes for common install problems.',
  '/support': 'Specialist Agent is free, open source and has no ads. How to support it with a donation, and where the money goes.',
  '/recommended': 'Services and parts for AI agent work, grouped by need, with the free option first and every affiliate link labeled next to the button.',
  '/badge': 'Add an "Install with Specialist Agent" badge to your project README, so readers can add your project with Specialist Agent.',
  '/create-skill': `Write a skill (SKILL.md) for ${aiSentence('en', 3)} in your browser: answer a few questions, check the preview and send it to the catalog.`,
  '/marketplace-calculator': TEXTS['calc.description'][1],
}

/** The same descriptions in Portuguese, for the pages under /pt. */
export const ROUTE_DESCRIPTIONS_PT: Readonly<Record<string, string>> = {
  '/explore': `Busque skills e servidores MCP para ${aiSentence('pt', 3)}, plugins e mods do Claude Code e apps de IA, com origem, licença e análise.`,
  '/packs': `Um pack por objetivo, instalado de uma vez: skills e servidores MCP para ${aiSentence('pt', 3)}, e plugins e mods para o Claude Code.`,
  '/community': 'Quem contribui, discussões, vídeos de criadores e packs da comunidade do Specialist Agent, o gerenciador de pacotes para agentes de IA.',
  '/creators': 'As pessoas em volta do Specialist Agent: criadores com vídeos sobre projetos do catálogo e quem contribui com código, packs, perfis e dicas.',
  '/pack': 'Alguém compartilhou um setup de IA com você. Veja cada item com o resultado da análise e depois instale, copie ou comece o seu a partir dele.',
  '/setup': 'Seu setup: as skills, os plugins e os servidores MCP que você escolheu, conferidos com o seu PC, e o plano que o Specialist Agent segue para instalar.',
  '/how-it-works': `Como o Specialist Agent instala packs para ${aiSentence('pt', 3)}: escolha, confira o PC e confirme; depois atualize, desligue ou remova.`,
  '/help': 'Ajuda do Specialist Agent: a documentação, onde perguntar, como avisar de um erro ou falha de segurança e como resolver problemas de instalação.',
  '/support': 'O Specialist Agent é grátis, de código aberto e sem anúncios. Veja como apoiar com uma doação e para onde vai o dinheiro.',
  '/recommended': 'Serviços e peças para trabalhar com agentes de IA, por necessidade, com a opção grátis primeiro e cada link de afiliado marcado ao lado do botão.',
  '/badge': 'Coloque o selo "Instalar com o Specialist Agent" no README do seu projeto, para quem lê instalar com o Specialist Agent.',
  '/create-skill': `Escreva no navegador uma skill (SKILL.md) para ${aiSentence('pt', 3)}: responda a algumas perguntas, confira a prévia e envie ao catálogo.`,
  '/marketplace-calculator': TEXTS['calc.description'][0],
}

/** JSON-LD inside a `<script>`: `<` escaped so the text never closes the tag (site/seo.md R5). */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')

const absolute = (brand: PublicConfig['brand'], route: string) => brand.url.replace(/\/$/, '') + (route === '/' ? '/' : route)

/**
 * The site's structured data (site/seo.md R4): the product as a `SoftwareApplication` and, with `brand.url`, the
 * `WebSite` with its catalog search. Facts only: free, the license of the repository, its source and npm package.
 */
export function siteJsonLd(brand: PublicConfig['brand'], repo: string, npmVersion: string, lang: Language = 'en'): Record<string, unknown> {
  const url = brand.url ? absolute(brand, '/') : ''
  const npm = 'https://www.npmjs.com/package/specialist-agent'
  const app: Record<string, unknown> = {
    '@type': 'SoftwareApplication',
    ...(url ? { '@id': `${url}#app`, url } : {}),
    name: brand.name,
    alternateName: 'specialist-agent',
    description: sloganOf(brand, lang),
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: CATEGORY[lang],
    operatingSystem: 'Windows, macOS, Linux',
    inLanguage: ['en', 'pt-BR'],
    isAccessibleForFree: true,
    license: 'https://opensource.org/licenses/MIT',
    ...(npmVersion ? { softwareVersion: npmVersion } : {}),
    downloadUrl: npm,
    sameAs: [...(repo ? [`https://github.com/${repo}`] : []), npm],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
  }
  if (!url) return { '@context': 'https://schema.org', ...app }
  const site = {
    '@type': 'WebSite',
    '@id': `${url}#website`,
    url,
    name: brand.name,
    description: sloganOf(brand, lang),
    inLanguage: ['en', 'pt-BR'],
    potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${absolute(brand, addressIn('/explore', lang))}?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
  }
  return { '@context': 'https://schema.org', '@graph': [site, app] }
}

/** The first step of a trail. */
const HOME = { en: 'Home', pt: 'Início' } as const

/** A trail of `[name, route]` pairs as a `BreadcrumbList`, with absolute addresses (site/seo.md R20). */
const breadcrumbs = (brand: PublicConfig['brand'], trail: readonly (readonly [string, string])[], lang: Language) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, route], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(brand, addressIn(route, lang)) })),
})

/** A list of `[name, route]` pairs as an `ItemList` (site/seo.md R20). */
const itemList = (brand: PublicConfig['brand'], name: string, entries: readonly (readonly [string, string])[], lang: Language) => ({
  '@type': 'ItemList',
  name,
  numberOfItems: entries.length,
  itemListElement: entries.map(([n, route], i) => ({ '@type': 'ListItem', position: i + 1, name: n, url: absolute(brand, addressIn(route, lang)) })),
})

/** The GitHub address of an item's `repo`, `owner/name` in the catalog; empty for anything else. */
function repoUrl(repo: string): string {
  const r = String(repo || '').trim()
  return /^[\w.-]+\/[\w.-]+$/.test(r) ? `https://github.com/${r}` : ''
}

/**
 * An item page's structured data (site/seo.md R20): the trail Home, Explore, item, and the project as
 * `SoftwareSourceCode` with its repository and, when GitHub reports one, its license. Nothing without `brand.url`.
 */
export function itemJsonLd(brand: PublicConfig['brand'], item: Item, lang: Language = 'en'): Record<string, unknown> | null {
  if (!brand.url) return null
  const name = textOf(item, 'name', lang)
  const code = repoUrl(item.repo)
  const license = item.gh?.license
  const source = {
    '@type': 'SoftwareSourceCode',
    name,
    description: textOf(item, 'what', lang) || textOf(item, 'sub', lang) || undefined,
    url: absolute(brand, addressIn(itemRoute(item.id), lang)),
    ...(code ? { codeRepository: code } : {}),
    ...(license && license !== 'NOASSERTION' ? { license } : {}),
  }
  return { '@context': 'https://schema.org', '@graph': [breadcrumbs(brand, [[HOME[lang], '/'], [pageTitle('nav.explore', lang), '/explore'], [name, itemRoute(item.id)]], lang), source] }
}

/** A pack page's structured data (site/seo.md R20): the trail Home, Packs, pack, and its items as an `ItemList`. */
export function packJsonLd(brand: PublicConfig['brand'], pack: Pack, items: readonly Item[], lang: Language = 'en'): Record<string, unknown> | null {
  if (!brand.url) return null
  const name = textOf(pack, 'name', lang)
  const list = itemList(brand, name, items.map((m) => [textOf(m, 'name', lang), itemRoute(m.id)] as const), lang)
  return { '@context': 'https://schema.org', '@graph': [breadcrumbs(brand, [[HOME[lang], '/'], [pageTitle('nav.packs', lang), '/packs'], [name, packRoute(pack.id)]], lang), list] }
}

/** The packs page's structured data (site/seo.md R20): every official pack as an `ItemList`. */
export function packsJsonLd(brand: PublicConfig['brand'], packs: readonly Pack[], lang: Language = 'en'): Record<string, unknown> | null {
  if (!brand.url) return null
  return { '@context': 'https://schema.org', ...itemList(brand, pageTitle('nav.packs', lang), packs.map((p) => [textOf(p, 'name', lang), packRoute(p.id)] as const), lang) }
}

/**
 * Canonical, alternates and Open Graph of a route. With a title, the page is `<title> · <brand>`; without one (the home
 * page), the brand and its category. The description is the page's own, otherwise the one ROUTE_DESCRIPTIONS has for
 * the route, otherwise the slogan (the home page); the image is the one drawn for the route (PAGE_IMAGES),
 * otherwise `/og.png`, unless the page passes its own. With `lang` `pt`
 * the page is the one under /pt: its canonical, its texts and its locale are Portuguese (site/language.md R4, R17). Without `brand.url`, no canonical, alternates or `og:url` (R7).
 */
export function routeMetadata(brand: PublicConfig['brand'], route: string, title?: string, ownDescription?: string, image: string = pageImage(route), lang: Language = 'en'): Metadata {
  const url = !!brand.url
  const address = addressIn(route, lang)
  // A route without a description of its own takes the one written for it, never the slogan of every page (R2).
  const description = ownDescription || (lang === 'pt' ? ROUTE_DESCRIPTIONS_PT : ROUTE_DESCRIPTIONS)[route]
  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    alternates: url ? { canonical: address, languages: routeAlternates(route) } : undefined,
    openGraph: {
      type: 'website',
      siteName: brand.name,
      title: title ? `${title} · ${brand.name}` : homeTitle(brand, lang),
      description: description || sloganOf(brand, lang),
      url: url ? address : undefined,
      images: [image || DEFAULT_IMAGE],
      locale: lang === 'pt' ? 'pt_BR' : 'en_US',
      alternateLocale: [lang === 'pt' ? 'en_US' : 'pt_BR'],
    },
  }
}

/** The share image of an item page, drawn at build time (site/share.md R6). */
export const itemImage = (id: string) => `/og/items/${id}.png`

/**
 * An item page: its name as the title, what it does as the description, in English like the HTML (each text from the
 * item's `en` block, falling back to Portuguese), and its own share image (site/item-page.md R3, site/share.md R6).
 */
export const itemMetadata = (brand: PublicConfig['brand'], item: Item, lang: Language = 'en'): Metadata =>
  routeMetadata(brand, itemRoute(item.id), textOf(item, 'name', lang), textOf(item, 'what', lang) || textOf(item, 'sub', lang) || undefined, itemImage(item.id), lang)

/** The size every cover has (site/pack-cover.md R1); `/og.png` has the same, so the screens reserve the space before it loads. */
export const COVER_SIZE = { width: 1200, height: 630 } as const

/**
 * The cover a pack shows on its card, on its page and in its share image: the one the build chose (the pack's own file,
 * otherwise its theme's), otherwise the default image (site/pack-cover.md R3).
 */
export const packCover = (pack: Pick<Pack, 'cover'>): string => pack.cover || DEFAULT_IMAGE

/** The widths of the small copies of each cover, made by `scripts/cover-sizes.mjs` (site/pack-cover.md R9). */
export const COVER_WIDTHS = [400, 800, 1200] as const

/** The `srcset` of a pack's cover, with its WebP copies; undefined for the default image, which has none (R9). */
export const coverSrcSet = (pack: Pick<Pack, 'cover'>): string | undefined => {
  const id = /^\/covers\/([\w.-]+)\.png$/.exec(pack.cover ?? '')?.[1]
  return id && COVER_WIDTHS.map((w) => `/cover-sizes/${id}-${w}.webp ${w}w`).join(', ')
}

/**
 * A pack page: its name as the title and its tagline (the goal when there is none) as the description, in English like
 * the HTML (each text from the pack's `en` block, falling back to Portuguese); the image is the pack's cover
 * (site/pack-page.md R11, site/pack-cover.md R4).
 */
export const packMetadata = (brand: PublicConfig['brand'], pack: Pack, lang: Language = 'en'): Metadata =>
  routeMetadata(brand, packRoute(pack.id), textOf(pack, 'name', lang), textOf(pack, 'pitch', lang) || textOf(pack, 'goal', lang) || undefined, packCover(pack), lang)

/**
 * An issue page: its English title (the Portuguese one without it), and its week as the description, in English like
 * the HTML (site/newsletter.md R7).
 */
export function newsletterMetadata(brand: PublicConfig['brand'], issue: IssueSummary, lang: Language = 'en'): Metadata {
  const week = weekParts(issue.week)
  const description = week ? (lang === 'pt' ? `Newsletter da semana ${week.number} de ${week.year}.` : `Newsletter for week ${week.number} of ${week.year}.`) : undefined
  return routeMetadata(brand, newsletterRoute(issue.week), issueTitle(issue, lang === 'en'), description, undefined, lang)
}

/**
 * A creator page: the creator's name as the title and how many videos and projects as the description, in English like
 * the HTML; the default image (site/creator-page.md R4).
 */
export function creatorMetadata(brand: PublicConfig['brand'], slug: string, creator: { name: string; videos: number; items: readonly string[] }, lang: Language = 'en'): Metadata {
  if (lang === 'pt') {
    const videos = creator.videos === 1 ? '1 vídeo' : `${creator.videos} vídeos`
    const projects = creator.items.length === 1 ? '1 projeto' : `${creator.items.length} projetos`
    return routeMetadata(brand, creatorRoute(slug), creator.name, `${videos} de ${creator.name} sobre ${projects} do catálogo.`, undefined, 'pt')
  }
  const videos = creator.videos === 1 ? '1 video' : `${creator.videos} videos`
  const items = creator.items.length === 1 ? '1 project' : `${creator.items.length} projects`
  return routeMetadata(brand, creatorRoute(slug), creator.name, `${videos} by ${creator.name} about ${items} in the catalog.`)
}
