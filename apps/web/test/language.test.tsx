// The language of the generated HTML and its switch in the browser (docs/specs/site/language.md R4, R5).
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { Providers } from './support'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/explore',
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
