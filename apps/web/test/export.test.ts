// Checks the exported site (apps/web/out), as it goes to GitHub Pages. Run the build first (npm run build).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const OUT = join(__dirname, '..', 'out')
const read = (p: string) => readFileSync(join(OUT, p), 'utf8')
const config = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))
const all = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? all(join(d, n)) : [join(d, n)]))

describe.skipIf(!existsSync(join(OUT, 'index.html')))('exported site', () => {
  it('has everything GitHub Pages, the CLI and the app need', () => {
    const files = ['.nojekyll', 'CNAME', '404.html', 'index.html', 'explorar.html', 'packs.html', 'setup.html', 'como-funciona.html', 'apoie.html', 'termos.html', 'terms.html', 'privacidade.html', 'privacy.html', 'transparencia.html', 'transparency.html', 'seguranca.html', 'security.html', 'catalog.json', 'app.json', 'cursos.json', 'instalar.ps1', 'instalar.sh', '.well-known/security.txt', 'robots.txt', 'sitemap.xml', 'favicon.svg', 'apple-touch-icon.png', 'og.png', 'logo.svg', 'logo-completo-animado.svg', 'logo-completo-escuro-animado.svg', 'vendor/jszip.min.js', 'vendor/qrcode.js']
    expect(files.filter((f) => !existsSync(join(OUT, f)))).toEqual([])
    expect(read('CNAME')).toBe(new URL(config.marca.url).hostname + '\n')
    expect(JSON.parse(read('catalog.json'))).toEqual(JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8')))
    // geradoEm changes on every "node scripts/data.mjs" (typecheck, dev, preview): compares the rest of the feed.
    const withoutTime = (text: string) => ({ ...JSON.parse(text), geradoEm: null })
    expect(withoutTime(read('app.json'))).toEqual(withoutTime(readFileSync(join(ROOT, 'catalog/app.json'), 'utf8')))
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
  it('home page with the language, alternates, brand and no old name', () => {
    const html = read('index.html')
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<html lang="pt-BR"')
    expect(html).toContain(`hrefLang="en" href="${config.marca.url}/?lang=en"`)
    expect(html).toContain('hrefLang="x-default"')
    expect(html).toContain('Specialist <b>Agent</b>')
    expect(html).toContain('application/ld+json')
    expect(html).not.toMatch(/Plugaí|Pacotaí|sem fins lucrativos/i)
  })
  it('each route page has its own canonical, alternates and og:url (not the home page\'s)', () => {
    const html = read('explorar.html')
    expect(html).toContain(`<link rel="canonical" href="${config.marca.url}/explorar"`)
    expect(html).toContain(`hrefLang="en" href="${config.marca.url}/explorar?lang=en"`)
    expect(html).toContain(`<meta property="og:url" content="${config.marca.url}/explorar"`)
    expect(html).toContain(`<meta property="og:title" content="Explorar · ${config.marca.nome}"`)
  })
  it('the 404 has the content policy and the brand name from the config in its title', () => {
    const html = read('404.html')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(`Página não encontrada · Page not found · ${config.marca.nome}`)
  })
  it('legal pages in both languages, linked to each other', () => {
    expect(read('terms.html')).toContain('<html lang="en"')
    expect(read('privacy.html')).toContain('Privacy policy')
    expect(read('termos.html')).toContain('href="/terms"')
    expect(read('terms.html')).toContain('href="/termos"')
    expect(read('termos.html')).toContain('href="/seguranca"')
    expect(read('privacidade.html')).toContain('hrefLang="en"')
    expect(read('privacidade.html')).toContain(config.responsavel.nome)
  })
  // The search goes through every file of the exported site; on Windows it takes longer than the default 5 seconds.
  it('"em breve" only on the Support page, no ads, and no config secret on the site', () => {
    const texts = all(OUT).filter((f) => /\.(html|js|txt)$/.test(f) && !f.endsWith('cursos.json'))
    const js = texts.filter((f) => f.endsWith('.js')).map((f) => readFileSync(f, 'utf8')).join('\n')
    const isSupportPage = (f: string) => /[\\/]apoie(\.html|[\\/]index\.html)$/.test(f)
    const html = texts.filter((f) => f.endsWith('.html') && !isSupportPage(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(html).not.toMatch(/em breve|coming soon/i)
    expect(html + js).not.toMatch(/Anuncie aqui|Advertise here/)
    expect(js).not.toContain(config.responsavel.email)
    expect(js).not.toMatch(/"responsavel"|supabaseAnonKey|googleClientIdDesktop/)
    if (config.responsavel.cnpj) expect(js).not.toContain(config.responsavel.cnpj)
    expect(js).not.toContain('window.claude')
  }, 30000)
})
