// Metadata of each page of the (site) group: its own canonical, alternates and Open Graph (site/seo.md R3, R6, R7).
// Next replaces a page's `alternates` and `openGraph` whole instead of merging them with the layout's, so each page
// gets the full objects from here.
import type { Metadata } from 'next'
import type { Item, Pack } from '@/lib/catalog'
import type { PublicConfig } from '@/lib/config'

/** The routes of the (site) group besides the home page, in sitemap order. */
export const SITE_ROUTES = ['/explore', '/packs', '/community', '/profiles', '/setup', '/how-it-works', '/support', '/badge'] as const

/** Alternate languages of a route: `<route>?lang=pt`, `<route>?lang=en` and the route itself as `x-default` (the sitemap uses the same). */
export const routeAlternates = (route: string) => ({ 'pt-BR': `${route}?lang=pt`, en: `${route}?lang=en`, 'x-default': route })

/** The address of an item's own page (site/item-page.md R1). */
export const itemRoute = (id: string) => `/items/${id}`

/** The address of a pack's own page (site/pack-page.md R1). */
export const packRoute = (id: string) => `/packs/${id}`

/** The default share image; a page with an image of its own passes it to routeMetadata (site/pack-page.md R11). */
export const DEFAULT_IMAGE = '/og.png'

/**
 * Canonical, alternates and Open Graph of a route. With a title, the page is `<title> · <brand>`; without one (the home
 * page), the brand name. The description is the slogan unless the page has its own; the image is `/og.png` unless the
 * page has its own. Without `marca.url`, no canonical, alternates or `og:url` (R7).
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
      description: description || marca.slogan,
      url: url ? route : undefined,
      images: [image || DEFAULT_IMAGE],
      locale: 'pt_BR',
      alternateLocale: ['en_US'],
    },
  }
}

/** An item page: its name as the title and what it does as the description, in Portuguese like the HTML (site/item-page.md R3). */
export const itemMetadata = (marca: PublicConfig['marca'], item: Item): Metadata => routeMetadata(marca, itemRoute(item.id), item.name, item.what || item.sub || undefined)

/** The size every cover has (site/pack-cover.md R1); `/og.png` has the same, so the screens reserve the space before it loads. */
export const COVER_SIZE = { width: 1200, height: 630 } as const

/**
 * The cover a pack shows on its card, on its page and in its share image: the one the build chose (the pack's own file,
 * otherwise its theme's), otherwise the default image (site/pack-cover.md R3).
 */
export const packCover = (pack: Pick<Pack, 'cover'>): string => pack.cover || DEFAULT_IMAGE

/**
 * A pack page: its name as the title and its tagline (the goal when there is none) as the description, in Portuguese like
 * the HTML; the image is the pack's cover (site/pack-page.md R11, site/pack-cover.md R4).
 */
export const packMetadata = (marca: PublicConfig['marca'], pack: Pack): Metadata => routeMetadata(marca, packRoute(pack.id), pack.name, pack.pitch || pack.goal || undefined, packCover(pack))
