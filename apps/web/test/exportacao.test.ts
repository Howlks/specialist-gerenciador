// Checks the exported site (apps/web/out), as it goes to GitHub Pages. Run the build first (npm run build).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..', '..', '..')
const OUT = join(__dirname, '..', 'out')
const ler = (p: string) => readFileSync(join(OUT, p), 'utf8')
const config = JSON.parse(readFileSync(join(RAIZ, 'data/config.json'), 'utf8'))
const todos = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? todos(join(d, n)) : [join(d, n)]))

describe.skipIf(!existsSync(join(OUT, 'index.html')))('site exportado', () => {
  it('tem tudo o que o GitHub Pages, o CLI e o app precisam', () => {
    const arquivos = ['.nojekyll', 'CNAME', '404.html', 'index.html', 'explorar.html', 'packs.html', 'setup.html', 'como-funciona.html', 'apoie.html', 'termos.html', 'terms.html', 'privacidade.html', 'privacy.html', 'transparencia.html', 'transparency.html', 'seguranca.html', 'security.html', 'catalog.json', 'app.json', 'cursos.json', 'instalar.ps1', 'instalar.sh', '.well-known/security.txt', 'robots.txt', 'sitemap.xml', 'favicon.svg', 'apple-touch-icon.png', 'og.png', 'logo.svg', 'logo-completo-animado.svg', 'logo-completo-escuro-animado.svg', 'vendor/jszip.min.js', 'vendor/qrcode.js']
    expect(arquivos.filter((f) => !existsSync(join(OUT, f)))).toEqual([])
    expect(ler('CNAME')).toBe(new URL(config.marca.url).hostname + '\n')
    expect(JSON.parse(ler('catalog.json'))).toEqual(JSON.parse(readFileSync(join(RAIZ, 'catalog/catalog.json'), 'utf8')))
    // geradoEm changes on every "node scripts/dados.mjs" (typecheck, dev, preview): compares the rest of the feed.
    const semHora = (texto: string) => ({ ...JSON.parse(texto), geradoEm: null })
    expect(semHora(ler('app.json'))).toEqual(semHora(readFileSync(join(RAIZ, 'catalog/app.json'), 'utf8')))
  })
  it('cada página com pasta de dados também tem um index.html dentro dela', () => {
    const paginas = readdirSync(OUT).filter((n) => n.endsWith('.html') && n !== 'index.html' && existsSync(join(OUT, n.slice(0, -5))))
    expect(paginas.length).toBeGreaterThan(5)
    for (const p of paginas) expect(existsSync(join(OUT, p.slice(0, -5), 'index.html'))).toBe(true)
  })
  it('os dados de navegação de cada página também têm o nome com pontos que o navegador pede (sem 404 no console)', () => {
    // On Linux Next already writes the name with dots; on Windows it writes into folders and pos-build makes the copy.
    const dados = todos(OUT).filter((f) => !/[\\/]_next[\\/]/.test(f))
    const planos = dados.filter((f) => /[\\/]__next\.[^\\/]+\.txt$/.test(f))
    expect(planos.length).toBeGreaterThan(5)
    const segmentos = dados.filter((f) => /[\\/]__next\.[^\\/]+[\\/]/.test(f))
    for (const f of segmentos) {
      const rel = f.slice(OUT.length + 1).split(/[\\/]/)
      const i = rel.findIndex((p) => p.startsWith('__next.'))
      expect(existsSync(join(OUT, ...rel.slice(0, i), rel.slice(i).join('.'))), f).toBe(true)
    }
  })
  it('início com idioma, alternativos, marca e sem nome antigo', () => {
    const html = ler('index.html')
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<html lang="pt-BR"')
    expect(html).toContain(`hrefLang="en" href="${config.marca.url}/?lang=en"`)
    expect(html).toContain('hrefLang="x-default"')
    expect(html).toContain('Specialist <b>Agent</b>')
    expect(html).toContain('application/ld+json')
    expect(html).not.toMatch(/Plugaí|Pacotaí|sem fins lucrativos/i)
  })
  it('páginas legais nos dois idiomas, ligadas entre si', () => {
    expect(ler('terms.html')).toContain('<html lang="en"')
    expect(ler('privacy.html')).toContain('Privacy policy')
    expect(ler('termos.html')).toContain('href="/terms"')
    expect(ler('terms.html')).toContain('href="/termos"')
    expect(ler('termos.html')).toContain('href="/seguranca"')
    expect(ler('privacidade.html')).toContain('hrefLang="en"')
    expect(ler('privacidade.html')).toContain(config.responsavel.nome)
  })
  // The search goes through every file of the exported site; on Windows it takes longer than the default 5 seconds.
  it('"em breve" só na página Apoie, sem anúncio, e nenhum segredo do config no site', () => {
    const textos = todos(OUT).filter((f) => /\.(html|js|txt)$/.test(f) && !f.endsWith('cursos.json'))
    const js = textos.filter((f) => f.endsWith('.js')).map((f) => readFileSync(f, 'utf8')).join('\n')
    const apoie = (f: string) => /[\\/]apoie(\.html|[\\/]index\.html)$/.test(f)
    const html = textos.filter((f) => f.endsWith('.html') && !apoie(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(html).not.toMatch(/em breve|coming soon/i)
    expect(html + js).not.toMatch(/Anuncie aqui|Advertise here/)
    expect(js).not.toContain(config.responsavel.email)
    expect(js).not.toMatch(/"responsavel"|supabaseAnonKey|googleClientIdDesktop/)
    if (config.responsavel.cnpj) expect(js).not.toContain(config.responsavel.cnpj)
    expect(js).not.toContain('window.claude')
  }, 30000)
})
