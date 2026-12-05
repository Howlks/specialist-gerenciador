// Metadata of each page of the (site) group: its own canonical, alternates and Open Graph (site/seo.md R3, R6, R7).
// Next replaces a page's `alternates` and `openGraph` whole instead of merging them with the layout's, so each page
// gets the full objects from here.
import type { Metadata } from 'next'
import type { PublicConfig } from '@/lib/config'

/** The routes of the (site) group besides the home page, in sitemap order. */
export const SITE_ROUTES = ['/explore', '/packs', '/community', '/setup', '/how-it-works', '/support', '/badge'] as const

/** Alternate languages of a route: `<route>?lang=pt`, `<route>?lang=en` and the route itself as `x-default` (the sitemap uses the same). */
export const routeAlternates = (route: string) => ({ 'pt-BR': `${route}?lang=pt`, en: `${route}?lang=en`, 'x-default': route })

/**
 * Canonical, alternates and Open Graph of a route. With a title, the page is `<title> · <brand>`; without one (the home
 * page), the brand name. Without `marca.url`, no canonical, alternates or `og:url` (R7).
 */
export function routeMetadata(marca: PublicConfig['marca'], route: string, title?: string): Metadata {
  const url = !!marca.url
  return {
    ...(title ? { title } : {}),
    alternates: url ? { canonical: route, languages: routeAlternates(route) } : undefined,
    openGraph: {
      type: 'website',
      siteName: marca.nome,
      title: title ? `${title} · ${marca.nome}` : marca.nome,
      description: marca.slogan,
      url: url ? route : undefined,
      images: ['/og.png'],
      locale: 'pt_BR',
      alternateLocale: ['en_US'],
    },
  }
}
