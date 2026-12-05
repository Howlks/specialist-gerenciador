// Metadata of each (site) route: its own canonical, alternates and Open Graph, the same alternates as the sitemap.
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { routeMetadata, SITE_ROUTES } from '@/lib/seo'

const marca = { nome: 'Specialist Agent', slogan: 'Slogan', sloganEn: 'Slogan', url: 'https://example.org', prefixoCodigo: 'SA' }

/** The alternates of a sitemap entry, by its address. */
function sitemapAlternates(xml: string, loc: string) {
  const entry = xml.split('<url>').find((e) => e.includes(`<loc>${marca.url}${loc.replace(/&/g, '&amp;')}</loc>`))
  if (!entry) return undefined
  const links = [...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1]!, m[2]!.replace(marca.url, '')] as const)
  return Object.fromEntries(links)
}

describe('routeMetadata (seo.md R3, R6, R7)', () => {
  const xml = sitemapXml(marca.url, '2026-01-01')

  it.each(['/', ...SITE_ROUTES])('%s: the canonical is the route and the alternates match the sitemap', (route) => {
    const m = routeMetadata(marca, route, route === '/' ? undefined : 'Page')
    expect(m.alternates?.canonical).toBe(route)
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, route))
    expect(m.alternates?.languages).toEqual({ 'pt-BR': `${route}?lang=pt`, en: `${route}?lang=en`, 'x-default': route })
  })

  it('og:url is the route; og:title is "<page> · <brand>", the brand name on the home page', () => {
    const page = routeMetadata(marca, '/explore', 'Explorar')
    expect(page.title).toBe('Explorar')
    expect(page.openGraph).toMatchObject({ url: '/explore', title: 'Explorar · Specialist Agent', siteName: 'Specialist Agent', description: 'Slogan', images: ['/og.png'] })
    const home = routeMetadata(marca, '/')
    expect(home.title).toBeUndefined()
    expect(home.openGraph).toMatchObject({ url: '/', title: 'Specialist Agent' })
  })

  it('the example pages are in the sitemap, with their languages by ?lang= (R8)', () => {
    for (const slug of ['3d-landing', 'browser-game', 'ai-images', 'app-database']) {
      const loc = `/examples/${slug}/`
      expect(sitemapAlternates(xml, loc), slug).toEqual({ 'pt-BR': `${loc}?lang=pt`, en: `${loc}?lang=en`, 'x-default': loc })
    }
  })

  it('without marca.url: no canonical, alternates or og:url', () => {
    const m = routeMetadata({ ...marca, url: '' }, '/packs', 'Packs')
    expect(m.alternates).toBeUndefined()
    expect(m.openGraph?.url).toBeUndefined()
    expect(m.openGraph?.title).toBe('Packs · Specialist Agent')
  })
})
