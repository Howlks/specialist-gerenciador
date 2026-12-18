// English routes and the old Portuguese addresses (site/routes-and-static-export.md R1-R3, R17-R20).
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { RedirectPage, redirectMetadata, redirectScript } from '@/features/redirect/RedirectPage'
import { LEGACY_FILES, REDIRECTS, type OldRoute } from '@/lib/redirects'

const ROOT = join(__dirname, '..', '..', '..')
const APP = join(__dirname, '..', 'src', 'app')
const OLD = Object.keys(REDIRECTS) as OldRoute[]
const config = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))

/** The route of every page.tsx, by route group: { '(site)': ['/', '/explore', ...], ... }. */
function pagesByGroup(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const group of readdirSync(APP).filter((n) => /^\(.+\)$/.test(n))) {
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

describe('English routes and the redirects of the old addresses', () => {
  const pages = pagesByGroup()
  const current = Object.entries(pages).flatMap(([group, routes]) => (group === '(redirects)' ? [] : routes))

  it('every old page route has its redirect page, and it goes to a page that exists', () => {
    expect([...pages['(redirects)']].sort()).toEqual([...OLD].sort())
    for (const old of OLD) {
      const source = readFileSync(join(APP, '(redirects)', old.slice(1), 'page.tsx'), 'utf8')
      expect(source, old).toContain(`redirectMetadata('${old}')`)
      expect(source, old).toContain(`<RedirectPage from="${old}" />`)
      expect(current, old).toContain(REDIRECTS[old])
    }
    expect(Object.values(REDIRECTS)).toEqual(expect.arrayContaining(['/support', '/how-it-works', '/explore', '/badge', '/pt/privacy', '/pt/terms', '/pt/security', '/pt/transparency']))
  })

  it('no page outside the redirects answers at an old address, and the Portuguese legal pages live under /pt/', () => {
    for (const old of OLD) expect(current).not.toContain(old)
    // Under the security page, the report of each item (security-and-seals.md R20).
    expect([...pages['(legal-pt)']].sort()).toEqual(['/pt/privacy', '/pt/security', '/pt/security/[id]', '/pt/terms', '/pt/transparency'])
    expect([...pages['(legal-en)']].sort()).toEqual(['/privacy', '/security', '/security/[id]', '/terms', '/transparency'])
    expect([...pages['(site)']].sort()).toEqual(['/', '/account', '/badge', '/community', '/compare', '/create-skill', '/creators/[slug]', '/explore', '/how-it-works', '/items/[id]', '/news', '/newsletter/[[...week]]', '/pack', '/packs', '/packs/[id]', '/profiles', '/setup', '/support'])
  })

  it('the redirect page: meta refresh 0, a script that keeps the query and the hash, a visible link', () => {
    const html = renderToStaticMarkup(createElement(RedirectPage, { from: '/explorar' }))
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/explore"/>')
    expect(html).toContain(`<script>${redirectScript('/explore')}</script>`)
    expect(html).toContain('<a href="/explore">/explore</a>')
    const location = { search: '?item=ollama&lang=en', hash: '#top', replace: vi.fn() }
    new Function('location', redirectScript('/explore'))(location)
    expect(location.replace).toHaveBeenCalledWith('/explore?item=ollama&lang=en#top')
  })

  it('the redirect page is noindex and its canonical is the new address', () => {
    for (const old of OLD) {
      const m = redirectMetadata(old)
      expect(m.robots, old).toMatchObject({ index: false })
      expect(m.alternates?.canonical, old).toBe(REDIRECTS[old])
    }
  })

  it('the sitemap has the new routes and no old one', () => {
    const sm = sitemapXml(config.brand.url, '2026-12-04')
    for (const route of ['/explore', '/community', '/how-it-works', '/support', '/badge', '/pt/terms', '/pt/privacy', '/pt/security', '/pt/transparency']) expect(sm).toContain(`<loc>${config.brand.url}${route}</loc>`)
    for (const old of OLD) expect(sm, old).not.toMatch(new RegExp(`${config.brand.url}${old}(?![\\w-])`))
    // The Portuguese and English legal pages point to each other.
    expect(sm).toContain(`<loc>${config.brand.url}/pt/terms</loc><lastmod>2026-12-04</lastmod>\n    <xhtml:link rel="alternate" hreflang="pt-BR" href="${config.brand.url}/pt/terms"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${config.brand.url}/terms"/>`)
  })
})

describe('no link to an old address', () => {
  // The files that may name an old address: the redirect table and the redirect pages built from it.
  const ALLOWED = (f: string) => f === 'apps/web/src/lib/redirects.ts' || f.startsWith('apps/web/src/app/(redirects)/')
  // Source, public files, scripts, workflows and READMEs. Tests, docs and specs describe the redirects, so they are not scanned.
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

  it('no source file links to an old route or old file name, except the redirect table', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && !ALLOWED(f) && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|svg|css|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    const found = files.flatMap((f) => {
      const text = readFileSync(join(ROOT, f), 'utf8')
      return OLD_LINKS.filter((re) => re.test(text)).map((re) => `${f}: ${re.exec(text)?.[0].trim()}`)
    })
    expect(found).toEqual([])
  })

  it('the old file names are copies made at build from the current files, never a second source', () => {
    const tracked = execFileSync('git', ['ls-files', 'apps/web/public'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
    for (const [old, current] of Object.entries(LEGACY_FILES)) {
      expect(tracked, old).not.toContain(`apps/web/public/${old}`)
      expect(tracked, current).toContain(`apps/web/public/${current}`)
    }
  })
})
