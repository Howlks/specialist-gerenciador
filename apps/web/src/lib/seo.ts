// Metadata of each page of the (site) group: its own canonical, alternates and Open Graph (site/seo.md R3, R6, R7).
// Next replaces a page's `alternates` and `openGraph` whole instead of merging them with the layout's, so each page
// gets the full objects from here.
import type { Metadata } from 'next'
import type { Item, Pack } from '@/lib/catalog'
import type { PublicConfig } from '@/lib/config'
import { TEXTS, type Key } from '@/lib/i18n/texts'
import { issueTitle, weekParts, type IssueSummary } from '@/lib/newsletter'

/** The routes of the (site) group besides the home page, in sitemap order. */
export const SITE_ROUTES = ['/explore', '/packs', '/news', '/community', '/profiles', '/setup', '/how-it-works', '/support', '/badge', '/create-skill'] as const

/** The page that writes a SKILL.md in the browser (site/create-skill-page.md). */
export const CREATE_SKILL_ROUTE = '/create-skill'

/** Alternate languages of a route: `<route>?lang=pt`, `<route>?lang=en` and the route itself as `x-default` (the sitemap uses the same). */
export const routeAlternates = (route: string) => ({ 'pt-BR': `${route}?lang=pt`, en: `${route}?lang=en`, 'x-default': route })

/** The address of an item's own page (site/item-page.md R1). */
export const itemRoute = (id: string) => `/items/${id}`

/** The address of a pack's own page (site/pack-page.md R1). */
export const packRoute = (id: string) => `/packs/${id}`

/** The address of a creator's own page (site/creator-page.md R1). */
export const creatorRoute = (slug: string) => `/creators/${slug}`

/** The list of published newsletters (site/newsletter.md R1). Out of SITE_ROUTES: it is in the sitemap only with an issue (R8). */
export const NEWSLETTER_ROUTE = '/newsletter'

/** The address of an issue's own page (site/newsletter.md R2). */
export const newsletterRoute = (week: string) => `${NEWSLETTER_ROUTE}/${week}`

/** The RSS feed of the published newsletters, a file and not a page (site/newsletter.md R10). */
export const NEWSLETTER_FEED = '/newsletter.xml'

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

/** The slogan in English, the Portuguese one when the config has no English slogan (site/language.md R10). */
export const sloganOf = (marca: PublicConfig['marca']) => marca.sloganEn || marca.slogan

/** The English text of a page title from the dictionary: the generated HTML is in English (site/language.md R4). */
export const pageTitle = (key: Key) => TEXTS[key][1] || TEXTS[key][0]

/** A catalog text in English, from the item's or pack's `en` block, falling back to Portuguese (site/language.md R10). */
const english = (o: Item | Pack, field: 'name' | 'what' | 'sub' | 'pitch' | 'goal'): string => {
  const en = o.en?.[field]
  if (typeof en === 'string' && en.trim()) return en
  const pt = (o as unknown as Record<string, unknown>)[field]
  return typeof pt === 'string' ? pt : ''
}

/**
 * Canonical, alternates and Open Graph of a route. With a title, the page is `<title> · <brand>`; without one (the home
 * page), the brand name. The description is the English slogan unless the page has its own; the image is `/og.png`
 * unless the page has its own. The locale is English, with Portuguese as the alternate, like the HTML (site/language.md
 * R4). Without `marca.url`, no canonical, alternates or `og:url` (R7).
 */
export function routeMetadata(marca: PublicConfig['marca'], route: string, title?: string, description?: string, image: string = DEFAULT_IMAGE): Metadata {
  const url = !!marca.url
  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    alternates: url ? { canonical: route, languages: routeAlternates(route) } : undefined,
    openGraph: {
      type: 'website',
      siteName: marca.nome,
      title: title ? `${title} · ${marca.nome}` : marca.nome,
      description: description || sloganOf(marca),
      url: url ? route : undefined,
      images: [image || DEFAULT_IMAGE],
      locale: 'en_US',
      alternateLocale: ['pt_BR'],
    },
  }
}

/** The share image of an item page, drawn at build time (site/share.md R6). */
export const itemImage = (id: string) => `/og/items/${id}.png`

/**
 * An item page: its name as the title, what it does as the description, in English like the HTML (each text from the
 * item's `en` block, falling back to Portuguese), and its own share image (site/item-page.md R3, site/share.md R6).
 */
export const itemMetadata = (marca: PublicConfig['marca'], item: Item): Metadata =>
  routeMetadata(marca, itemRoute(item.id), english(item, 'name'), english(item, 'what') || english(item, 'sub') || undefined, itemImage(item.id))

/** The size every cover has (site/pack-cover.md R1); `/og.png` has the same, so the screens reserve the space before it loads. */
export const COVER_SIZE = { width: 1200, height: 630 } as const

/**
 * The cover a pack shows on its card, on its page and in its share image: the one the build chose (the pack's own file,
 * otherwise its theme's), otherwise the default image (site/pack-cover.md R3).
 */
export const packCover = (pack: Pick<Pack, 'cover'>): string => pack.cover || DEFAULT_IMAGE

/**
 * A pack page: its name as the title and its tagline (the goal when there is none) as the description, in English like
 * the HTML (each text from the pack's `en` block, falling back to Portuguese); the image is the pack's cover
 * (site/pack-page.md R11, site/pack-cover.md R4).
 */
export const packMetadata = (marca: PublicConfig['marca'], pack: Pack): Metadata =>
  routeMetadata(marca, packRoute(pack.id), english(pack, 'name'), english(pack, 'pitch') || english(pack, 'goal') || undefined, packCover(pack))

/**
 * An issue page: its English title (the Portuguese one without it), and its week as the description, in English like
 * the HTML (site/newsletter.md R7).
 */
export function newsletterMetadata(marca: PublicConfig['marca'], issue: IssueSummary): Metadata {
  const week = weekParts(issue.week)
  return routeMetadata(marca, newsletterRoute(issue.week), issueTitle(issue, true), week ? `Newsletter for week ${week.number} of ${week.year}.` : undefined)
}

/**
 * A creator page: the creator's name as the title and how many videos and projects as the description, in English like
 * the HTML; the default image (site/creator-page.md R4).
 */
export function creatorMetadata(marca: PublicConfig['marca'], slug: string, creator: { name: string; videos: number; items: readonly string[] }): Metadata {
  const videos = creator.videos === 1 ? '1 video' : `${creator.videos} videos`
  const items = creator.items.length === 1 ? '1 project' : `${creator.items.length} projects`
  return routeMetadata(marca, creatorRoute(slug), creator.name, `${videos} by ${creator.name} about ${items} in the catalog.`)
}
