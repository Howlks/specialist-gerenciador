// Checks the exported site (apps/web/out), as it goes to GitHub Pages. Run the build first (npm run build).
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CREATOR_PAGES } from '@/features/community/creator-pages'

const ROOT = join(__dirname, '..', '..', '..')
const OUT = join(__dirname, '..', 'out')
const read = (p: string) => readFileSync(join(OUT, p), 'utf8')
const config = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))
/** The first JSON-LD block of a page, found with indexOf (no pattern over script tags). */
function ldOf(html: string) {
  const open = '<script type="application/ld+json">'
  const start = html.indexOf(open)
  if (start < 0) return {}
  const end = html.indexOf('</script>', start)
  return JSON.parse(html.slice(start + open.length, end))
}
/** Every JSON-LD block of a page, in order. */
function ldAll(html: string) {
  const open = '<script type="application/ld+json">'
  const out: Record<string, unknown>[] = []
  for (let i = html.indexOf(open); i >= 0; i = html.indexOf(open, i + open.length)) out.push(JSON.parse(html.slice(i + open.length, html.indexOf('</script>', i))))
  return out
}
const all = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? all(join(d, n)) : [join(d, n)]))

describe.skipIf(!existsSync(join(OUT, 'index.html')))('exported site', () => {
  it('one 1200 by 630 PNG share image per catalog item, and the item page points to it (site/share.md R6)', () => {
    const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8'))
    const bad = catalog.items.map((m: { id: string }) => `og/items/${m.id}.png`).filter((f: string) => {
      if (!existsSync(join(OUT, f))) return true
      const png = readFileSync(join(OUT, f))
      return png.subarray(1, 4).toString() !== 'PNG' || png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630
    })
    expect(bad).toEqual([])
    expect(read('items/superpowers.html')).toMatch(/<meta property="og:image" content="[^"]*\/og\/items\/superpowers\.png"/)
  })

  it('has everything GitHub Pages, the CLI and the app need', () => {
    const files = ['.nojekyll', 'CNAME', '404.html', 'index.html', 'explore.html', 'packs.html', 'newsletter.html', 'setup.html', 'how-it-works.html', 'support.html', 'badge.html', 'pt/terms.html', 'terms.html', 'pt/privacy.html', 'privacy.html', 'pt/transparency.html', 'transparency.html', 'pt/security.html', 'security.html', 'pt/security/index.html', 'security/index.html', 'catalog.json', 'app.json', 'courses.json', 'community.json', 'tips.json', 'numbers.json', 'feed.xml', 'feed.json', 'news.html', 'newsletter.xml', 'install.ps1', 'install.sh', 'badge/install.svg', 'badge/install-pt.svg', '.well-known/security.txt', 'robots.txt', 'sitemap.xml', 'llms.txt', 'favicon.svg', 'apple-touch-icon.png', 'og.png', 'logo.svg', 'logo-full-animated.svg', 'logo-full-dark-animated.svg', 'vendor/jszip.min.js', 'vendor/qrcode.js']
    expect(files.filter((f) => !existsSync(join(OUT, f)))).toEqual([])
    // Nothing shipped reads /cursos.json, so it is gone; the old logo names too.
    expect(['cursos.json', 'logo-completo.svg', 'logo-completo-animado.svg'].filter((f) => existsSync(join(OUT, f)))).toEqual([])
    expect(read('CNAME')).toBe(new URL(config.brand.url).hostname + '\n')
    expect(JSON.parse(read('catalog.json'))).toEqual(JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')))
    // generatedAt changes on every "node scripts/data.mjs" (typecheck, dev, preview): compares the rest of the feed.
    const withoutTime = (text: string) => ({ ...JSON.parse(text), generatedAt: null })
    expect(withoutTime(read('app.json'))).toEqual(withoutTime(readFileSync(join(ROOT, 'catalog/app.json'), 'utf8')))
    // generatedAt also changes on every data build: compares the packs.
    const withoutStamp = (text: string) => ({ ...JSON.parse(text), generatedAt: null })
    expect(withoutStamp(read('community.json'))).toEqual(withoutStamp(readFileSync(join(ROOT, 'catalog/community.json'), 'utf8')))
    expect(withoutStamp(read('tips.json'))).toEqual(withoutStamp(readFileSync(join(ROOT, 'catalog/tips.json'), 'utf8')))
  })
  it('the feed carries the sha256 of the bytes /catalog.json serves (core/catalog-validate-download.md R23)', () => {
    const served = createHash('sha256').update(readFileSync(join(OUT, 'catalog.json'))).digest('hex')
    expect(JSON.parse(read('app.json')).catalog).toEqual({ sha256: served })
  })
  it('each page with a data folder also has an index.html inside it', () => {
    const pages = readdirSync(OUT).filter((n) => n.endsWith('.html') && n !== 'index.html' && existsSync(join(OUT, n.slice(0, -5))))
    expect(pages.length).toBeGreaterThan(5)
    for (const p of pages) expect(existsSync(join(OUT, p.slice(0, -5), 'index.html'))).toBe(true)
  })
  it('each page\'s navigation data also has the dotted name the browser asks for (no 404 in the console)', () => {
    // On Linux Next already writes the name with dots; on Windows it writes into folders and post-build makes the copy.
    const data = all(OUT).filter((f) => !/[\\/]_next[\\/]/.test(f))
    const plans = data.filter((f) => /[\\/]__next\.[^\\/]+\.txt$/.test(f))
    expect(plans.length).toBeGreaterThan(5)
    const segments = data.filter((f) => /[\\/]__next\.[^\\/]+[\\/]/.test(f))
    for (const f of segments) {
      const rel = f.slice(OUT.length + 1).split(/[\\/]/)
      const i = rel.findIndex((p) => p.startsWith('__next.'))
      expect(existsSync(join(OUT, ...rel.slice(0, i), rel.slice(i).join('.'))), f).toBe(true)
    }
  })
  it('home page in English, with the alternates, brand, English JSON-LD and no old name (language.md R4, seo.md R4)', () => {
    const html = read('index.html')
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<html lang="en"')
    expect(html).toContain(`hrefLang="en" href="${config.brand.url}"`)
    expect(html).toContain(`hrefLang="pt-BR" href="${config.brand.url}/pt"`)
    expect(html).toContain(`hrefLang="x-default" href="${config.brand.url}"`)
    expect(html).toContain('<meta property="og:locale" content="en_US"')
    expect(html).toContain('<meta property="og:locale:alternate" content="pt_BR"')
    expect(html).toContain('Specialist <b>Agent</b>')
    const graph: Record<string, unknown>[] = ldOf(html)['@graph'] ?? []
    const app = graph.find((x) => x['@type'] === 'SoftwareApplication')!
    expect(app.inLanguage).toEqual(['en', 'pt-BR'])
    expect(app.description).toBe(config.en?.slogan || config.brand.slogan)
    expect(graph.find((x) => x['@type'] === 'WebSite')).toMatchObject({ url: `${config.brand.url}/` })
    // The title says what the product is (seo.md R1).
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`${config.brand.name} · Package manager for AI coding agents`)
    expect(html).not.toMatch(/Plugaí|Pacotaí|sem fins lucrativos/i)
  })
  it('each route page has its own canonical, alternates and og:url (not the home page\'s), and an English title', () => {
    const html = read('explore.html')
    expect(html).toContain('<html lang="en"')
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/explore"`)
    expect(html).toContain(`hrefLang="en" href="${config.brand.url}/explore"`)
    expect(html).toContain(`<meta property="og:url" content="${config.brand.url}/explore"`)
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`Explore · ${config.brand.name}`)
    expect(html).toContain(`<meta property="og:title" content="Explore · ${config.brand.name}"`)
  })
  it('every page has its Portuguese twin under pt/, in Portuguese without JavaScript, with its own canonical (language.md R17, seo.md R6)', () => {
    const inEnglish = all(OUT).map((f) => f.slice(OUT.length + 1).replace(/\\/g, '/')).filter((f) => f.endsWith('.html') && !/^(?:pt|_next|security|examples)\/|^(?:pt|404|_not-found|maintenance|security|terms|privacy|transparency)\.html$|^_not-found\//.test(f))
    expect(inEnglish.length).toBeGreaterThan(300)
    expect(inEnglish.filter((f) => !existsSync(join(OUT, 'pt', f)) && f !== 'index.html')).toEqual([])
    expect(read('pt/index.html')).toBe(read('pt.html'))
    const home = read('pt.html')
    expect(home).toContain('<html lang="pt-BR"')
    expect(home).toContain(`<link rel="canonical" href="${config.brand.url}/pt"`)
    expect(/<title>([^<]*)<\/title>/.exec(home)?.[1]).toBe(`${config.brand.name} · Gerenciador de pacotes para agentes de IA`)
    const explore = read('pt/explore.html')
    expect(/<title>([^<]*)<\/title>/.exec(explore)?.[1]).toBe(`Explorar · ${config.brand.name}`)
    expect(explore).toContain(`hrefLang="pt-BR" href="${config.brand.url}/pt/explore"`)
    expect(explore).toMatch(/<h1[^>]*>[^<]*Explor/)
    expect(explore).toContain('href="/pt/packs"')
    expect(explore).not.toContain('href="/packs"')
    expect(read('sitemap.xml')).toContain(`<loc>${config.brand.url}/pt/items/superpowers</loc>`)
  })
  it('every catalog item has items/<id>.html and items/<id>/index.html, with its own title and canonical (item-page.md R1, R3)', () => {
    const items: { id: string; name: string; what?: string; en?: { what?: string } }[] = JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')).items
    expect(items.length).toBeGreaterThan(10)
    const missing = items.flatMap((m) => [`items/${m.id}.html`, `items/${m.id}/index.html`]).filter((f) => !existsSync(join(OUT, f)))
    expect(missing).toEqual([])
    const html = read('items/superpowers.html')
    // In English like the rest of the HTML: the description from the item's en block (language.md R4, R10).
    const item = items.find((m) => m.id === 'superpowers')!
    const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    expect(html).toContain('<html lang="en"')
    expect(decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '')).toBe(item.en?.what || item.what)
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/items/superpowers"`)
    expect(html).toContain(`hrefLang="en" href="${config.brand.url}/items/superpowers"`)
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`Superpowers · ${config.brand.name}`)
    expect(html).toMatch(/<h1[^>]*>Superpowers<\/h1>/)
    expect(read('sitemap.xml')).toContain(`<loc>${config.brand.url}/items/superpowers</loc>`)
  })
  it('every catalog item has its report in both languages, with its folders, and none in the sitemap (security-and-seals.md R20)', () => {
    const items: { id: string }[] = JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')).items
    const missing = items.flatMap((m) => [`security/${m.id}.html`, `security/${m.id}/index.html`, `pt/security/${m.id}.html`, `pt/security/${m.id}/index.html`]).filter((f) => !existsSync(join(OUT, f)))
    expect(missing).toEqual([])
    const html = read('pt/security/superpowers.html')
    expect(html).toContain('<html lang="pt-BR"')
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/pt/security/superpowers"`)
    expect(read('security/superpowers.html')).toContain('<html lang="en"')
    expect(read('sitemap.xml')).not.toContain('/security/')
  })
  it('every official pack has packs/<id>.html and packs/<id>/index.html, with its own title and canonical (pack-page.md R1, R11)', () => {
    const packs: { id: string; name: string; en?: { name?: string } }[] = JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')).packs
    expect(packs.length).toBeGreaterThan(5)
    const missing = packs.flatMap((p) => [`packs/${p.id}.html`, `packs/${p.id}/index.html`]).filter((f) => !existsSync(join(OUT, f)))
    expect(missing).toEqual([])
    const pack = packs.find((p) => p.id === 'agencia')!
    const html = read('packs/agencia.html')
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/packs/agencia"`)
    // The English name of the pack, the Portuguese one without it (language.md R4, R10).
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`${pack.en?.name || pack.name} · ${config.brand.name}`)
    expect(html).toMatch(/<h1[^>]*>[^<]+<\/h1>/)
    expect(read('packs/index.html')).toBe(read('packs.html'))
    expect(read('sitemap.xml')).toContain(`<loc>${config.brand.url}/packs/agencia</loc>`)
  })
  it('every creator of the catalog videos has creators/<name>.html and creators/<name>/index.html, with its own title and canonical (creator-page.md R1, R4)', () => {
    expect(CREATOR_PAGES.length).toBeGreaterThan(5)
    const missing = CREATOR_PAGES.flatMap((p) => [`creators/${p.slug}.html`, `creators/${p.slug}/index.html`]).filter((f) => !existsSync(join(OUT, f)))
    expect(missing).toEqual([])
    const page = CREATOR_PAGES[0]!
    const html = read(`creators/${page.slug}.html`)
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/creators/${page.slug}"`)
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`${page.creator.name} · ${config.brand.name}`)
    expect(read('sitemap.xml')).toContain(`<loc>${config.brand.url}/creators/${page.slug}</loc>`)
  })
  it('the newsletter list is exported, with one page per published issue; the footer link, the sitemap, the feed and the noindex follow the data (newsletter.md R1, R7 to R10, R12)', () => {
    const issues: { week: string; title: string; titleEn?: string }[] =JSON.parse(readFileSync(join(ROOT, 'catalog/newsletter.json'), 'utf8')).issues
    const html = read('newsletter.html')
    expect(html).toContain(`<link rel="canonical" href="${config.brand.url}/newsletter"`)
    expect(html).toContain(`<meta property="og:title" content="Newsletter · ${config.brand.name}"`)
    expect(html).toMatch(/<h1[^>]*>Newsletter<\/h1>/)
    expect(read('newsletter/index.html')).toBe(html)
    expect(issues.flatMap((i) => [`newsletter/${i.week}.html`, `newsletter/${i.week}/index.html`]).filter((f) => !existsSync(join(OUT, f)))).toEqual([])
    // A title is what a person typed: the HTML writes its quotes, `&`, `<` and `>` as entities.
    const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" }
    const typed = (html: string) => html.replace(/&(?:amp|lt|gt|quot|#x27);/g, (entity) => ENTITIES[entity])
    for (const i of issues) expect(typed(/<title>([^<]*)<\/title>/.exec(read(`newsletter/${i.week}.html`))?.[1] ?? ''), i.week).toBe(`${i.titleEn || i.title} · ${config.brand.name}`)
    // With no issue published: the page says so, search engines are asked not to keep it, and nothing points to it.
    const some = issues.length > 0
    expect(html.includes('No issue published yet.')).toBe(!some)
    expect(/<meta name="robots" content="noindex/.test(html)).toBe(!some)
    expect(read('index.html').includes('href="/newsletter"')).toBe(some)
    expect(read('sitemap.xml').includes('/newsletter')).toBe(some)
    // The feed is always there, with one item per issue up to 20; the head names it only when there is an issue.
    const feed = read('newsletter.xml')
    expect(feed.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"')).toBe(true)
    expect(feed).toContain(`<atom:link href="${config.brand.url}/newsletter.xml" rel="self" type="application/rss+xml"/>`)
    expect(feed.split('<item>').length - 1).toBe(Math.min(issues.length, 20))
    for (const i of issues.slice(0, 20)) expect(feed, i.week).toContain(`<link>${config.brand.url}/newsletter/${i.week}</link>`)
    expect(read('index.html').includes('href="/newsletter.xml"')).toBe(some)
    expect(html.includes('href="/newsletter.xml"')).toBe(some)
  })
  it('the ecosystem report is exported in both languages only once one is published; with none, both addresses are out and nothing leads to them (ecosystem-report.md R7)', () => {
    const quarters = (JSON.parse(readFileSync(join(ROOT, 'data/ecosystem-reports.json'), 'utf8')).reports as { quarter: string; published: boolean }[]).filter((r) => r.published).map((r) => r.quarter)
    const some = quarters.length > 0
    const left = all(OUT).map((f) => f.slice(OUT.length + 1).replaceAll('\\', '/')).filter((f) => /^(?:pt\/)?report(?:[./]|$)/.test(f))
    if (!some) expect(left).toEqual([])
    for (const at of ['', 'pt/'])
      for (const page of some ? ['report', ...quarters.map((q) => `report/${q}`)] : []) {
        expect(left, at + page).toEqual(expect.arrayContaining([`${at}${page}.html`, `${at}${page}/index.html`]))
        expect(read(`${at}${page}.html`)).toContain(`<link rel="canonical" href="${config.brand.url}/${at}${page}"`)
      }
    expect(/\/report[</]/.test(read('sitemap.xml'))).toBe(some)
    for (const [page, href] of [['index.html', '/report'], ['pt.html', '/pt/report']] as const) expect(read(page).includes(`href="${href}"`), page).toBe(some)
    if (!some) expect(all(OUT).filter((f) => f.endsWith('.html') && /href="(?:\/pt)?\/report["/]/.test(readFileSync(f, 'utf8')))).toEqual([])
    expect(/\/report\b/.test(read('llms.txt'))).toBe(false)
  })
  it('the page of a pack with a cover points to it in the share image, and the cover file is exported (pack-cover.md R1, R4)', () => {
    const packs: { id: string; cover?: string }[] = JSON.parse(read('catalog.json')).packs
    const withCover = packs.filter((p) => p.cover)
    expect(withCover.length).toBeGreaterThan(0)
    for (const p of withCover) {
      expect(p.cover).toMatch(/^\/covers\/[a-z0-9._-]+\.png$/)
      expect(existsSync(join(OUT, p.cover!.slice(1))), p.cover).toBe(true)
      const html = read(`packs/${p.id}.html`)
      expect(html, p.id).toContain(`<meta property="og:image" content="${config.brand.url}${p.cover}"`)
      expect(html, p.id).toContain(`<meta name="twitter:image" content="${config.brand.url}${p.cover}"`)
    }
    // A pack with no cover of its own or of its theme keeps the default image.
    for (const p of packs.filter((x) => !x.cover)) expect(read(`packs/${p.id}.html`), p.id).toContain(`<meta property="og:image" content="${config.brand.url}/og.png"`)
  })
  it('the old Portuguese addresses and file names are not exported: they get the 404 (R20)', () => {
    for (const old of ['apoie', 'como-funciona', 'explorar', 'selo', 'privacidade', 'termos', 'seguranca', 'transparencia']) expect(existsSync(join(OUT, `${old}.html`)), old).toBe(false)
    for (const old of ['instalar.ps1', 'instalar.sh', 'selo/instalar.svg', 'selo/install.svg']) expect(existsSync(join(OUT, old)), old).toBe(false)
  })
  it('structured data, own descriptions and the files for AI assistants (seo.md R2, R19 to R21)', () => {
    const types = (html: string) => ldAll(html).flatMap((x) => ((x['@graph'] as Record<string, unknown>[]) ?? [x]).map((y) => y['@type']))
    expect(types(read('packs/agencia.html'))).toEqual(['WebSite', 'SoftwareApplication', 'BreadcrumbList', 'ItemList'])
    expect(types(read('items/superpowers.html'))).toEqual(['WebSite', 'SoftwareApplication', 'BreadcrumbList', 'SoftwareSourceCode'])
    expect(types(read('packs.html'))).toEqual(['WebSite', 'SoftwareApplication', 'ItemList'])
    // No two of these pages share a description.
    const desc = (p: string) => /<meta name="description" content="([^"]*)"/.exec(read(p))?.[1]
    const pages = ['index.html', 'explore.html', 'packs.html', 'how-it-works.html', 'create-skill.html', 'community.html', 'setup.html', 'support.html', 'badge.html']
    expect(new Set(pages.map(desc)).size).toBe(pages.length)
    expect(read('llms.txt')).toContain('package manager for AI coding agents')
    expect(read('llms-full.txt')).toContain(`(${config.brand.url}/items/superpowers)`)
  })
  it('the 404 has the content policy and the brand name from the config in its title', () => {
    const html = read('404.html')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`Página não encontrada · Page not found · ${config.brand.name}`)
  })
  it('legal pages in both languages, linked to each other', () => {
    expect(read('terms.html')).toContain('<html lang="en"')
    expect(read('privacy.html')).toContain('Privacy policy')
    expect(read('pt/terms.html')).toContain('<html lang="pt-BR"')
    expect(read('pt/terms.html')).toContain('href="/terms"')
    expect(read('terms.html')).toContain('href="/pt/terms"')
    expect(read('pt/terms.html')).toContain('href="/pt/security"')
    expect(read('pt/privacy.html')).toContain('hrefLang="en"')
    expect(read('pt/privacy.html')).toContain(`<link rel="canonical" href="${config.brand.url}/pt/privacy"`)
    expect(read('pt/privacy.html')).toContain(config.owner.name)
  })
  // The search goes through every file of the exported site; with a page per item and per pack, on Windows it takes longer than the default limit.
  it('"em breve" only on the Support page, no ads, and no config secret on the site', () => {
    const texts = all(OUT).filter((f) => /\.(html|js|txt)$/.test(f))
    const js = texts.filter((f) => f.endsWith('.js')).map((f) => readFileSync(f, 'utf8')).join('\n')
    const isSupportPage = (f: string) => /[\\/]support(\.html|[\\/]index\.html)$/.test(f)
    const html = texts.filter((f) => f.endsWith('.html') && !isSupportPage(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(html).not.toMatch(/em breve|coming soon/i)
    expect(html + js).not.toMatch(/Anuncie aqui|Advertise here/)
    expect(js).not.toContain(config.owner.email)
    expect(js).not.toMatch(/"owner"|supabaseAnonKey|googleClientIdDesktop/)
    if (config.owner.cnpj) expect(js).not.toContain(config.owner.cnpj)
    expect(js).not.toContain('window.claude')
  }, 120000)
})
