// Metadata of each (site) route: its own canonical, alternates and Open Graph, the same alternates as the sitemap.
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { ITEMS, PACKS, itemById, packById } from '@/lib/catalog'
import { itemMetadata, itemRoute, packCover, packMetadata, packRoute, pageTitle, routeMetadata, SITE_ROUTES } from '@/lib/seo'
import { EN } from './support'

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

  it('in English like the HTML: locale en_US with pt_BR as the alternate, the English slogan, the Portuguese one without it (site/language.md R4, R10)', () => {
    const both = { ...marca, slogan: 'Slogan em português', sloganEn: 'Slogan in English' }
    expect(routeMetadata(both, '/explore', 'Explore').openGraph).toMatchObject({ locale: 'en_US', alternateLocale: ['pt_BR'], description: 'Slogan in English' })
    expect(routeMetadata({ ...both, sloganEn: '' }, '/explore', 'Explore').openGraph).toMatchObject({ description: 'Slogan em português' })
    // The page titles come from the dictionary, in English.
    expect(pageTitle('nav.explore')).toBe('Explore')
    expect(pageTitle('nav.how')).toBe('How it works')
  })

  it('the example pages are in the sitemap, with their languages by ?lang= (R8)', () => {
    for (const slug of ['3d-landing', 'browser-game', 'ai-images', 'app-database']) {
      const loc = `/examples/${slug}/`
      expect(sitemapAlternates(xml, loc), slug).toEqual({ 'pt-BR': `${loc}?lang=pt`, en: `${loc}?lang=en`, 'x-default': loc })
    }
  })

  it('an item page: its name, its description, its route as canonical and the same alternates as its sitemap entry (item-page.md R3, R4)', () => {
    const item = itemById('superpowers')!
    const m = itemMetadata(marca, item)
    // In English like the HTML, from the item's en block, with the Portuguese fallback of site/language.md R10.
    expect(m.title).toBe(EN.name(item))
    expect(m.description).toBe(EN.tx(item, 'what'))
    expect(m.alternates?.canonical).toBe('/items/superpowers')
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, '/items/superpowers'))
    expect(m.alternates?.languages).toEqual({ 'pt-BR': '/items/superpowers?lang=pt', en: '/items/superpowers?lang=en', 'x-default': '/items/superpowers' })
    expect(m.openGraph).toMatchObject({ url: '/items/superpowers', title: `${EN.name(item)} · Specialist Agent`, description: EN.tx(item, 'what') })
    // Without its own description, the slogan stays.
    expect(routeMetadata(marca, '/explore', 'Explorar').description).toBeUndefined()
  })

  it('an item or pack page uses its en block and falls back to Portuguese, text by text (site/language.md R10)', () => {
    const item = { ...itemById('superpowers')!, name: 'Nome', what: 'O que faz', sub: 'Resumo' }
    expect(itemMetadata(marca, { ...item, en: { name: 'Name', what: 'What it does' } })).toMatchObject({ title: 'Name', description: 'What it does' })
    expect(itemMetadata(marca, { ...item, en: { name: '  ', what: '' } })).toMatchObject({ title: 'Nome', description: 'O que faz' })
    expect(itemMetadata(marca, { ...item, en: undefined })).toMatchObject({ title: 'Nome', description: 'O que faz' })
    // Without what in either language, the summary: the English one, then the Portuguese one.
    expect(itemMetadata(marca, { ...item, what: '', en: { sub: 'Summary' } }).description).toBe('Summary')
    expect(itemMetadata(marca, { ...item, what: '', en: {} }).description).toBe('Resumo')
    const pack = { ...packById('agencia')!, name: 'Agência', pitch: 'Chamada', goal: 'Objetivo' }
    expect(packMetadata(marca, { ...pack, en: { name: 'Agency', pitch: 'Tagline' } })).toMatchObject({ title: 'Agency', description: 'Tagline' })
    expect(packMetadata(marca, { ...pack, en: { name: 'Agency' } })).toMatchObject({ title: 'Agency', description: 'Chamada' })
    expect(packMetadata(marca, { ...pack, pitch: '', en: { goal: 'Goal' } })).toMatchObject({ title: 'Agência', description: 'Goal' })
    expect(packMetadata(marca, { ...pack, en: undefined })).toMatchObject({ title: 'Agência', description: 'Chamada' })
  })

  it('the sitemap has one entry per item, with the alternates of the page (item-page.md R4)', () => {
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]!.replace(marca.url, ''))
    const items = locs.filter((l) => l.startsWith('/items/'))
    expect(items).toEqual(ITEMS.map((m) => `/items/${m.id}`))
    for (const m of ITEMS) expect(sitemapAlternates(xml, itemRoute(m.id)), m.id).toEqual(routeMetadata(marca, itemRoute(m.id), m.name).alternates?.languages)
  })

  it('a pack page: its name, its tagline, its route as canonical, /og.png and the same alternates as its sitemap entry (pack-page.md R11, R12)', () => {
    const pack = packById('agencia')!
    const m = packMetadata(marca, pack)
    expect(m.title).toBe(EN.tx(pack, 'name'))
    expect(m.description).toBe(EN.tx(pack, 'pitch'))
    expect(m.alternates?.canonical).toBe('/packs/agencia')
    expect(m.alternates?.languages).toEqual({ 'pt-BR': '/packs/agencia?lang=pt', en: '/packs/agencia?lang=en', 'x-default': '/packs/agencia' })
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, '/packs/agencia'))
    // The share image is the pack's cover: its own, its theme's, or /og.png without one (pack-cover.md R4).
    expect(m.openGraph).toMatchObject({ url: '/packs/agencia', title: `${EN.tx(pack, 'name')} · Specialist Agent`, description: EN.tx(pack, 'pitch'), images: [pack.cover ?? '/og.png'] })
    expect(packMetadata(marca, { ...pack, cover: '/covers/agencia.png' }).openGraph).toMatchObject({ images: ['/covers/agencia.png'] })
    expect(packMetadata(marca, { ...pack, cover: undefined }).openGraph).toMatchObject({ images: ['/og.png'] })
    expect(packCover({ cover: '/covers/theme-design.png' })).toBe('/covers/theme-design.png')
    expect(packCover({})).toBe('/og.png')
    // Without a tagline, the goal; a page with its own image passes it.
    expect(packMetadata(marca, { ...pack, pitch: '', en: { ...pack.en, pitch: '' } }).description).toBe(EN.tx(pack, 'goal'))
    expect(routeMetadata(marca, '/packs/agencia', pack.name, undefined, '/covers/agencia.png').openGraph).toMatchObject({ images: ['/covers/agencia.png'] })
  })

  it('the sitemap has one entry per pack, with the alternates of the page (pack-page.md R12)', () => {
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]!.replace(marca.url, ''))
    expect(locs.filter((l) => l.startsWith('/packs/'))).toEqual(PACKS.map((p) => `/packs/${p.id}`))
    for (const p of PACKS) expect(sitemapAlternates(xml, packRoute(p.id)), p.id).toEqual(packMetadata(marca, p).alternates?.languages)
  })

  it('without marca.url: no canonical, alternates or og:url', () => {
    const m = routeMetadata({ ...marca, url: '' }, '/packs', 'Packs')
    expect(m.alternates).toBeUndefined()
    expect(m.openGraph?.url).toBeUndefined()
    expect(m.openGraph?.title).toBe('Packs · Specialist Agent')
  })
})
