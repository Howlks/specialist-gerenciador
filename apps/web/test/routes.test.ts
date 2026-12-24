// English routes; the old Portuguese addresses are gone (site/routes-and-static-export.md R1-R3, R17-R20).
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { SITE_SEGMENTS } from '@/lib/site-path'

const ROOT = join(__dirname, '..', '..', '..')
const APP = join(__dirname, '..', 'src', 'app')
const config = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))
// The Portuguese page routes and public file names of 3.2.0, which now answer with the 404 (R20).
const OLD = ['/apoie', '/como-funciona', '/explorar', '/selo', '/privacidade', '/termos', '/seguranca', '/transparencia']
const OLD_FILES = ['instalar.ps1', 'instalar.sh', 'selo/instalar.svg', 'selo/install.svg']

/** The route of every page.tsx, by route group: { '(site)': ['/', '/explore', ...], ... }. */
function pagesByGroup(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const group of readdirSync(APP).filter((n) => n.startsWith('(') && n.endsWith(')'))) {
    const routes: string[] = []
    const walk = (dir: string, route: string) => {
      if (existsSync(join(dir, 'page.tsx'))) routes.push(route || '/')
      for (const n of readdirSync(dir)) if (statSync(join(dir, n)).isDirectory()) walk(join(dir, n), `${route}/${n}`)
    }
    walk(join(APP, group), '')
    out[group] = routes
  }
  return out
}

describe('English routes', () => {
  const pages = pagesByGroup()

  it('the route groups and their pages; the Portuguese legal pages live under /pt/', () => {
    expect(Object.keys(pages).sort()).toEqual(['(legal-en)', '(legal-pt)', '(site)', '(site-pt)'])
    // Under the security page, the report of each item (security-and-seals.md R20).
    expect([...pages['(legal-pt)']].sort()).toEqual(['/pt/privacy', '/pt/security', '/pt/security/[id]', '/pt/terms', '/pt/transparency'])
    expect([...pages['(legal-en)']].sort()).toEqual(['/privacy', '/security', '/security/[id]', '/terms', '/transparency'])
    expect([...pages['(site)']].sort()).toEqual(['/', '/account', '/badge', '/community', '/compare', '/create-skill', '/creators', '/creators/[slug]', '/explore', '/help', '/how-it-works', '/items/[id]', '/marketplace-calculator', '/news', '/newsletter/[[...week]]', '/pack', '/packs', '/packs/[id]', '/profiles', '/recommended', '/report/[[...quarter]]', '/setup', '/support'])
    // Every page of the site has its Portuguese twin under /pt, and the list the links use names them all (language.md R17, R18).
    const twin = (route: string) => (route === '/' ? '/pt' : `/pt${route}`)
    expect([...pages['(site-pt)']].sort()).toEqual(pages['(site)'].map(twin).sort())
    expect([...SITE_SEGMENTS].sort()).toEqual([...new Set(pages['(site)'].map((r) => r.split('/')[1]))].sort())
  })

  it('only SiteLink and the language hooks use the links and the router of Next: a direct one would leave /pt (language.md R18)', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'apps/web/src'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => /\.tsx?$/.test(f) && existsSync(join(ROOT, f)))
    const found = files.filter((f) => /from 'next\/link'|\b(?:useRouter|usePathname)\b[^\n]*from 'next\/navigation'/.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(found.sort()).toEqual(['apps/web/src/components/SiteLink.tsx', 'apps/web/src/lib/i18n/site-path.ts'])
  })

  it('the sitemap has the new routes', () => {
    const sm = sitemapXml(config.brand.url, '2026-12-04')
    for (const route of ['/explore', '/community', '/how-it-works', '/support', '/badge', '/pt/terms', '/pt/privacy', '/pt/security', '/pt/transparency']) expect(sm).toContain(`<loc>${config.brand.url}${route}</loc>`)
    // The Portuguese and English legal pages point to each other.
    expect(sm).toContain(`<loc>${config.brand.url}/pt/terms</loc><lastmod>2026-12-04</lastmod>\n    <xhtml:link rel="alternate" hreflang="pt-BR" href="${config.brand.url}/pt/terms"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${config.brand.url}/terms"/>`)
  })
})

describe('the old addresses get a 404', () => {
  it('no page answers at an old route and no public file has an old name', () => {
    const routes = Object.values(pagesByGroup()).flat()
    for (const old of OLD) expect(routes).not.toContain(old)
    const tracked = execFileSync('git', ['ls-files', 'apps/web/public'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
    for (const old of OLD_FILES) expect(tracked, old).not.toContain(`apps/web/public/${old}`)
    for (const current of ['install.ps1', 'install.sh', 'badge/install.svg', 'badge/install-pt.svg']) expect(tracked, current).toContain(`apps/web/public/${current}`)
  })

  // Source, public files, scripts, workflows and READMEs. Tests, docs and specs may name the old addresses.
  const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^SECURITY\.md$|^CONTRIBUTING\.md$/
  const names = OLD.map((r) => r.slice(1)).join('|')
  const OLD_LINKS = [
    // a route after the domain, a quote, a parenthesis, "=", a space or a template expression: "/apoie", (/termos.html), ${site}/explorar?item=
    new RegExp(`(?:specialistagent\\.com\\.br|\\$\\{[^}]*\\}|["'\`(=\\s]|^)/(?:${names})(?![\\w-])`, 'm'),
    /\binstalar\.(?:ps1|sh)\b/,
    /\bselo\/(?:instalar|install)\.svg/,
    /(?:specialistagent\.com\.br|["'`(=\s])\/cursos\.json/,
    /logo-completo/,
  ]

  it('no source file links to an old route or old file name', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|svg|css|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    const found = files.flatMap((f) => {
      const text = readFileSync(join(ROOT, f), 'utf8')
      return OLD_LINKS.filter((re) => re.test(text)).map((re) => `${f}: ${re.exec(text)?.[0].trim()}`)
    })
    expect(found).toEqual([])
  })
})
