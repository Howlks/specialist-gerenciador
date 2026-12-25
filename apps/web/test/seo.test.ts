// Metadata of each (site) route: its own canonical, alternates and Open Graph, the same alternates as the sitemap.
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { ITEMS, PACKS, itemById, packById } from '@/lib/catalog'
import { CATEGORY, homeTitle, itemJsonLd, itemMetadata, itemRoute, jsonLd, packCover, packJsonLd, packMetadata, packRoute, packsJsonLd, pageTitle, ROUTE_DESCRIPTIONS, ROUTE_DESCRIPTIONS_PT, routeMetadata, siteJsonLd, SITE_ROUTES } from '@/lib/seo'
import { TEXTS } from '@/lib/i18n/texts'
import { EN, PT } from './support'

const brand = { name: 'Specialist Agent', slogan: 'Slogan', sloganEn: 'Slogan', url: 'https://example.org', prefixoCodigo: 'SA' }

/** The alternates of a sitemap entry, by its address. */
function sitemapAlternates(xml: string, loc: string) {
  const entry = xml.split('<url>').find((e) => e.includes(`<loc>${brand.url}${loc.replace(/&/g, '&amp;')}</loc>`))
  if (!entry) return undefined
  const links = [...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1]!, m[2]!.replace(brand.url, '')] as const)
  return Object.fromEntries(links)
}

describe('routeMetadata (seo.md R3, R6, R7)', () => {
  const xml = sitemapXml(brand.url, '2026-01-01')

  it.each(['/', ...SITE_ROUTES])('%s: the canonical is the route and the alternates match the sitemap', (route) => {
    const m = routeMetadata(brand, route, route === '/' ? undefined : 'Page')
    expect(m.alternates?.canonical).toBe(route)
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, route))
    expect(m.alternates?.languages).toEqual({ 'pt-BR': route === '/' ? '/pt' : `/pt${route}`, en: route, 'x-default': route })
  })

  it('og:url is the route; og:title is "<page> · <brand>", the brand name on the home page', () => {
    const page = routeMetadata(brand, '/explore', 'Explorar')
    expect(page.title).toBe('Explorar')
    expect(page.openGraph).toMatchObject({ url: '/explore', title: 'Explorar · Specialist Agent', siteName: 'Specialist Agent', description: ROUTE_DESCRIPTIONS['/explore'], images: ['/og.png'] })
    const home = routeMetadata(brand, '/')
    expect(home.title).toBeUndefined()
    expect(home.openGraph).toMatchObject({ url: '/', title: 'Specialist Agent · Package manager for AI coding agents', description: 'Slogan' })
  })

  it('in English like the HTML: locale en_US with pt_BR as the alternate, the English slogan, the Portuguese one without it (site/language.md R4, R10)', () => {
    const both = { ...brand, slogan: 'Slogan em português', sloganEn: 'Slogan in English' }
    expect(routeMetadata(both, '/').openGraph).toMatchObject({ locale: 'en_US', alternateLocale: ['pt_BR'], description: 'Slogan in English' })
    expect(routeMetadata({ ...both, sloganEn: '' }, '/').openGraph).toMatchObject({ description: 'Slogan em português' })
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
    const m = itemMetadata(brand, item)
    // In English like the HTML, from the item's en block, with the Portuguese fallback of site/language.md R10.
    expect(m.title).toBe(EN.name(item))
    expect(m.description).toBe(EN.tx(item, 'what'))
    expect(m.alternates?.canonical).toBe('/items/superpowers')
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, '/items/superpowers'))
    expect(m.alternates?.languages).toEqual({ 'pt-BR': '/pt/items/superpowers', en: '/items/superpowers', 'x-default': '/items/superpowers' })
    expect(m.openGraph).toMatchObject({ url: '/items/superpowers', title: `${EN.name(item)} · Specialist Agent`, description: EN.tx(item, 'what') })
    // Without its own description, the slogan stays.
    expect(routeMetadata(brand, '/explore', 'Explorar').description).toBe(ROUTE_DESCRIPTIONS['/explore'])
  })

  it('under /pt: the canonical is the Portuguese address, the texts and the locale are Portuguese, and both addresses share the alternates (R6, R9)', () => {
    const both = { ...brand, slogan: 'Slogan em português', sloganEn: 'Slogan in English' }
    for (const route of ['/', ...SITE_ROUTES]) {
      const m = routeMetadata(both, route, route === '/' ? undefined : 'Página', undefined, undefined, 'pt')
      const address = route === '/' ? '/pt' : `/pt${route}`
      expect(m.alternates?.canonical).toBe(address)
      expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, address))
      expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, route))
      expect(m.openGraph).toMatchObject({ url: address, locale: 'pt_BR', alternateLocale: ['en_US'] })
    }
    expect(routeMetadata(both, '/', undefined, undefined, undefined, 'pt').openGraph).toMatchObject({ title: 'Specialist Agent · Gerenciador de pacotes para agentes de IA', description: 'Slogan em português' })
    expect(pageTitle('nav.explore', 'pt')).toBe('Explorar')
    const item = itemById('superpowers')!
    expect(itemMetadata(brand, item, 'pt')).toMatchObject({ title: PT.name(item), description: PT.tx(item, 'what') })
    const pack = packById('agencia')!
    expect(packMetadata(brand, pack, 'pt')).toMatchObject({ title: PT.tx(pack, 'name'), description: PT.tx(pack, 'pitch') })
    const [trail, code] = (itemJsonLd(brand, item, 'pt') as { '@graph': Record<string, unknown>[] })['@graph']
    expect((trail!.itemListElement as { name: string; item: string }[]).map((x) => [x.name, x.item])).toEqual([['Início', 'https://example.org/pt'], ['Explorar', 'https://example.org/pt/explore'], [PT.name(item), 'https://example.org/pt/items/superpowers']])
    expect(code!.url).toBe('https://example.org/pt/items/superpowers')
  })

  it('an item or pack page uses its en block and falls back to Portuguese, text by text (site/language.md R10)', () => {
    const item = { ...itemById('superpowers')!, name: 'Nome', what: 'O que faz', sub: 'Resumo' }
    expect(itemMetadata(brand, { ...item, en: { name: 'Name', what: 'What it does' } })).toMatchObject({ title: 'Name', description: 'What it does' })
    expect(itemMetadata(brand, { ...item, en: { name: '  ', what: '' } })).toMatchObject({ title: 'Nome', description: 'O que faz' })
    expect(itemMetadata(brand, { ...item, en: undefined })).toMatchObject({ title: 'Nome', description: 'O que faz' })
    // Without what in either language, the summary: the English one, then the Portuguese one.
    expect(itemMetadata(brand, { ...item, what: '', en: { sub: 'Summary' } }).description).toBe('Summary')
    expect(itemMetadata(brand, { ...item, what: '', en: {} }).description).toBe('Resumo')
    const pack = { ...packById('agencia')!, name: 'Agência', pitch: 'Chamada', goal: 'Objetivo' }
    expect(packMetadata(brand, { ...pack, en: { name: 'Agency', pitch: 'Tagline' } })).toMatchObject({ title: 'Agency', description: 'Tagline' })
    expect(packMetadata(brand, { ...pack, en: { name: 'Agency' } })).toMatchObject({ title: 'Agency', description: 'Chamada' })
    expect(packMetadata(brand, { ...pack, pitch: '', en: { goal: 'Goal' } })).toMatchObject({ title: 'Agência', description: 'Goal' })
    expect(packMetadata(brand, { ...pack, en: undefined })).toMatchObject({ title: 'Agência', description: 'Chamada' })
  })

  it('the sitemap has one entry per item, with the alternates of the page (item-page.md R4)', () => {
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]!.replace(brand.url, ''))
    const items = locs.filter((l) => l.startsWith('/items/'))
    expect(items).toEqual(ITEMS.map((m) => `/items/${m.id}`))
    expect(locs.filter((l) => l.startsWith('/pt/items/'))).toEqual(ITEMS.map((m) => `/pt/items/${m.id}`))
    for (const m of ITEMS) expect(sitemapAlternates(xml, itemRoute(m.id)), m.id).toEqual(routeMetadata(brand, itemRoute(m.id), m.name).alternates?.languages)
  })

  it('a pack page: its name, its tagline, its route as canonical, /og.png and the same alternates as its sitemap entry (pack-page.md R11, R12)', () => {
    const pack = packById('agencia')!
    const m = packMetadata(brand, pack)
    expect(m.title).toBe(EN.tx(pack, 'name'))
    expect(m.description).toBe(EN.tx(pack, 'pitch'))
    expect(m.alternates?.canonical).toBe('/packs/agencia')
    expect(m.alternates?.languages).toEqual({ 'pt-BR': '/pt/packs/agencia', en: '/packs/agencia', 'x-default': '/packs/agencia' })
    expect(m.alternates?.languages).toEqual(sitemapAlternates(xml, '/packs/agencia'))
    // The share image is the pack's cover: its own, its theme's, or /og.png without one (pack-cover.md R4).
    expect(m.openGraph).toMatchObject({ url: '/packs/agencia', title: `${EN.tx(pack, 'name')} · Specialist Agent`, description: EN.tx(pack, 'pitch'), images: [pack.cover ?? '/og.png'] })
    expect(packMetadata(brand, { ...pack, cover: '/covers/agencia.png' }).openGraph).toMatchObject({ images: ['/covers/agencia.png'] })
    expect(packMetadata(brand, { ...pack, cover: undefined }).openGraph).toMatchObject({ images: ['/og.png'] })
    expect(packCover({ cover: '/covers/theme-design.png' })).toBe('/covers/theme-design.png')
    expect(packCover({})).toBe('/og.png')
    // Without a tagline, the goal; a page with its own image passes it.
    expect(packMetadata(brand, { ...pack, pitch: '', en: { ...pack.en, pitch: '' } }).description).toBe(EN.tx(pack, 'goal'))
    expect(routeMetadata(brand, '/packs/agencia', pack.name, undefined, '/covers/agencia.png').openGraph).toMatchObject({ images: ['/covers/agencia.png'] })
  })

  it('the sitemap has one entry per pack, with the alternates of the page (pack-page.md R12)', () => {
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]!.replace(brand.url, ''))
    expect(locs.filter((l) => l.startsWith('/packs/'))).toEqual(PACKS.map((p) => `/packs/${p.id}`))
    for (const p of PACKS) expect(sitemapAlternates(xml, packRoute(p.id)), p.id).toEqual(packMetadata(brand, p).alternates?.languages)
  })

  it('without brand.url: no canonical, alternates or og:url', () => {
    const m = routeMetadata({ ...brand, url: '' }, '/packs', 'Packs')
    expect(m.alternates).toBeUndefined()
    expect(m.openGraph?.url).toBeUndefined()
    expect(m.openGraph?.title).toBe('Packs · Specialist Agent')
  })
})

describe('category, descriptions and structured data (seo.md R1, R2, R4, R5, R20)', () => {
  it('the home page title names the category; every other page is <page> · <brand>', () => {
    expect(homeTitle(brand)).toBe(`Specialist Agent · ${CATEGORY.en}`)
    expect(CATEGORY.en).toBe('Package manager for AI coding agents')
    expect(CATEGORY.pt).toBe('Gerenciador de pacotes para agentes de IA')
    // The hero eyebrow names it too, in each language (R1).
    expect(TEXTS['hero.eyebrow'][0].startsWith(CATEGORY.pt)).toBe(true)
    expect(TEXTS['hero.eyebrow'][1].startsWith(CATEGORY.en)).toBe(true)
  })

  it('each route without a description of its own has one written for it, unique, in English and up to 160 characters', () => {
    const own = new Set(['/news', '/profiles'])
    for (const route of SITE_ROUTES.filter((r) => !own.has(r))) {
      const d = ROUTE_DESCRIPTIONS[route]
      expect(d, route).toBeTruthy()
      expect(d!.length, route).toBeLessThanOrEqual(160)
      expect(routeMetadata(brand, route, 'Page').description, route).toBe(d)
    }
    // The Portuguese page of the same routes has its own too, within the same limit.
    expect(Object.keys(ROUTE_DESCRIPTIONS_PT)).toEqual(Object.keys(ROUTE_DESCRIPTIONS))
    for (const [route, d] of Object.entries(ROUTE_DESCRIPTIONS_PT)) expect(d.length, route).toBeLessThanOrEqual(160)
    expect(new Set(Object.values(ROUTE_DESCRIPTIONS_PT)).size).toBe(Object.keys(ROUTE_DESCRIPTIONS).length)
    const all = Object.values(ROUTE_DESCRIPTIONS)
    expect(new Set(all).size).toBe(all.length)
    expect(all.join(' ')).not.toMatch(/\b(guarantee|best|#1|number one|rank)/i)
    // A page that passes its own keeps it.
    expect(routeMetadata(brand, '/explore', 'Explore', 'Own').description).toBe('Own')
  })

  it('the site JSON-LD: WebSite with the catalog search and the SoftwareApplication, facts only (R4)', () => {
    const ld = siteJsonLd(brand, 'Howlks/specialist-gerenciador', '3.0.0') as { '@graph': Record<string, unknown>[] }
    const [site, app] = ld['@graph']
    expect(site).toMatchObject({ '@type': 'WebSite', url: 'https://example.org/', name: 'Specialist Agent', inLanguage: ['en', 'pt-BR'] })
    expect(site!.potentialAction).toEqual({ '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: 'https://example.org/explore?q={search_term_string}' }, 'query-input': 'required name=search_term_string' })
    expect(app).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'Specialist Agent',
      description: 'Slogan',
      url: 'https://example.org/',
      applicationCategory: 'DeveloperApplication',
      applicationSubCategory: CATEGORY.en,
      operatingSystem: 'Windows, macOS, Linux',
      isAccessibleForFree: true,
      license: 'https://opensource.org/licenses/MIT',
      softwareVersion: '3.0.0',
      sameAs: ['https://github.com/Howlks/specialist-gerenciador', 'https://www.npmjs.com/package/specialist-agent'],
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' },
    })
    // Nothing made up: no rating, review, download count or award.
    expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|review|interactionStatistic|award|downloads/i)
    // Without brand.url: the application alone, with no address and no WebSite; without a version, no softwareVersion.
    const bare = siteJsonLd({ ...brand, url: '' }, 'Howlks/specialist-gerenciador', '') as Record<string, unknown>
    expect(bare['@type']).toBe('SoftwareApplication')
    expect(bare).not.toHaveProperty('url')
    expect(bare).not.toHaveProperty('softwareVersion')
    expect(bare).not.toHaveProperty('@graph')
  })

  it('JSON-LD escapes < so the text cannot close the script tag (R5)', () => {
    const text = jsonLd({ name: '</script><script>alert(1)</script>' })
    expect(text).not.toContain('<')
    expect(JSON.parse(text).name).toBe('</script><script>alert(1)</script>')
  })

  it('an item page: the trail Home, Explore, item and the project with its repository and license (R20)', () => {
    const item = itemById('superpowers')!
    const ld = itemJsonLd(brand, item) as { '@graph': Record<string, unknown>[] }
    const [trail, code] = ld['@graph']
    expect(trail).toEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.org/' },
        { '@type': 'ListItem', position: 2, name: 'Explore', item: 'https://example.org/explore' },
        { '@type': 'ListItem', position: 3, name: EN.name(item), item: 'https://example.org/items/superpowers' },
      ],
    })
    expect(code).toMatchObject({ '@type': 'SoftwareSourceCode', name: EN.name(item), url: 'https://example.org/items/superpowers', codeRepository: `https://github.com/${item.repo}` })
    expect(code!.license).toBe(item.gh.license || undefined)
    expect((itemJsonLd(brand, { ...item, gh: { ...item.gh, license: null } }) as { '@graph': Record<string, unknown>[] })['@graph'][1]).not.toHaveProperty('license')
    expect(itemJsonLd({ ...brand, url: '' }, item)).toBeNull()
  })

  it('a pack page: the trail Home, Packs, pack and its items as a list; the packs page lists every pack (R20)', () => {
    const pack = packById('agencia')!
    const items = pack.mods.map((id) => itemById(id)!)
    const ld = packJsonLd(brand, pack, items) as { '@graph': Record<string, unknown>[] }
    const [trail, list] = ld['@graph']
    expect((trail!.itemListElement as { item: string }[]).map((x) => x.item)).toEqual(['https://example.org/', 'https://example.org/packs', 'https://example.org/packs/agencia'])
    expect(list).toMatchObject({ '@type': 'ItemList', numberOfItems: items.length })
    expect((list!.itemListElement as { url: string; position: number }[]).map((x) => x.url)).toEqual(items.map((m) => `https://example.org/items/${m.id}`))
    const all = packsJsonLd(brand, PACKS) as { itemListElement: { url: string }[] }
    expect(all.itemListElement.map((x) => x.url)).toEqual(PACKS.map((p) => `https://example.org/packs/${p.id}`))
    expect(packJsonLd({ ...brand, url: '' }, pack, items)).toBeNull()
    expect(packsJsonLd({ ...brand, url: '' }, PACKS)).toBeNull()
  })
})