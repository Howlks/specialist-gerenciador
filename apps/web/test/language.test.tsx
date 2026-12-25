// The language of the generated HTML and its switch in the browser (docs/specs/site/language.md R4, R5).
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SiteLink from '@/components/SiteLink'
import { Header } from '@/features/layout/Header'
import { englishAddress, useLanguage } from '@/lib/i18n/LanguageProvider'
import { isSiteRoute, plainRoute, ptRoute } from '@/lib/site-path'
import { changeState, readState } from '@/lib/state'
import { Providers } from './support'

const path = vi.hoisted(() => ({ now: '/explore' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => path.now,
}))

function Probe() {
  const { T, ready } = useLanguage()
  return <p data-ready={ready}>{T.t('nav.explore')}</p>
}

const root = document.documentElement

afterEach(() => {
  history.replaceState(null, '', '/')
  localStorage.clear()
  root.lang = 'en'
  root.classList.remove('lang-pending')
})

describe('the build-time language is English (R4, R5)', () => {
  it('the server render is in English, before any detection', () => {
    const html = renderToString(<Providers><Probe /></Providers>)
    expect(html).toContain('>Explore</p>')
    expect(html).toContain('data-ready="false"')
  })

  it('a Portuguese visitor (the tests run in a Brazil time zone): React swaps the texts, marks <html> pt-BR and shows the body', () => {
    // What the script before the first paint leaves for a page that is going to open in Portuguese.
    root.lang = 'pt-BR'
    root.classList.add('lang-pending')
    render(<Providers><Probe /></Providers>)
    expect(screen.getByText('Explorar').dataset.ready).toBe('true')
    expect(root.lang).toBe('pt-BR')
    expect(root.classList.contains('lang-pending')).toBe(false)
  })

  it('an English visitor (?lang=en) keeps the English of the HTML and <html lang="en">', () => {
    history.replaceState(null, '', '/explore?lang=en')
    render(<Providers><Probe /></Providers>)
    expect(screen.getByText('Explore').dataset.ready).toBe('true')
    expect(root.lang).toBe('en')
    expect(root.classList.contains('lang-pending')).toBe(false)
  })
})

describe('the Portuguese address, /pt (R17, R18)', () => {
  afterEach(() => {
    path.now = '/explore'
  })

  it('the server render is in Portuguese, and neither the saved language nor ?lang= changes it', () => {
    expect(renderToString(<Providers address="pt"><Probe /></Providers>)).toContain('>Explorar</p>')
    changeState((e) => ({ ...e, lang: 'en' }))
    history.replaceState(null, '', '/pt/explore?lang=en')
    render(<Providers address="pt"><Probe /></Providers>)
    expect(screen.getByText('Explorar').dataset.ready).toBe('true')
    expect(root.lang).toBe('pt-BR')
  })

  it('links between pages stay under /pt; files, legal pages, anchors and other sites do not change', () => {
    const hrefs = ['/', '/explore?q=x', '/items/superpowers', '/#packs', '/feed.xml', '/pt/terms', '/examples/3d-landing', '#content', 'https://github.com/a/b']
    const links = <>{hrefs.map((h) => <SiteLink key={h} href={h}>{h}</SiteLink>)}</>
    const { unmount } = render(<Providers address="pt">{links}</Providers>)
    const shown = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(shown()).toEqual(['/pt', '/pt/explore?q=x', '/pt/items/superpowers', '/pt#packs', '/feed.xml', '/pt/terms', '/examples/3d-landing', '#content', 'https://github.com/a/b'])
    unmount()
    render(<Providers>{links}</Providers>)
    expect(shown()).toEqual(hrefs)
  })

  it('the header marks the section of the page, and its links stay in Portuguese', () => {
    path.now = '/pt/news'
    render(<Providers address="pt"><Header /></Providers>)
    const link = screen.getAllByRole('link', { name: 'Novidades' })[0]!
    expect(link.getAttribute('href')).toBe('/pt/news')
    expect(link.getAttribute('aria-current')).toBe('page')
  })

  it('the English page of a Portuguese address keeps the search and the hash, without ?lang=', () => {
    expect(englishAddress({ pathname: '/pt/explore', search: '?q=a&lang=pt', hash: '#x' })).toBe('/explore?q=a#x')
    expect(englishAddress({ pathname: '/pt', search: '', hash: '' })).toBe('/')
    expect(readState().lang).not.toBe('pt')
  })

  it('the two addresses of a route go back and forth', () => {
    for (const r of ['/', '/explore', '/items/superpowers', '/newsletter/2026-W50']) expect(plainRoute(ptRoute(r))).toBe(r)
    expect(plainRoute('/pt/')).toBe('/')
    expect(plainRoute('/ptx')).toBe('/ptx')
    for (const r of ['//evil.example', '/terms', '/explorex', 'explore']) expect(isSiteRoute(r), r).toBe(false)
  })
})
