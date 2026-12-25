// "Quem apoia" on /support (docs/specs/site/supporters.md R4 to R7).
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Support, Supporters } from '@/features/support/Support'
import { SUPPORTERS } from '@/features/support/supporters'
import { Providers } from './support'

const section = () => screen.getByRole('region', { name: 'Quem apoia' })

describe('supporters list', () => {
  it('R4, R5: one chip per supporter, a link only with url, nofollow ugc, and the month', () => {
    render(
      <Providers>
        <Supporters
          list={[
            { name: 'Ada', since: '2026-11', via: 'pix', url: 'https://ada.dev/' },
            { name: 'Zé', since: '2025-01', via: 'sponsors' },
          ]}
        />
      </Providers>,
    )
    const items = within(section()).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const link = within(items[0]!).getByRole('link', { name: 'Ada' })
    expect(link.getAttribute('href')).toBe('https://ada.dev/')
    expect(link.getAttribute('rel')).toBe('nofollow ugc noopener noreferrer')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(items[0]!.textContent).toMatch(/desde nov\.? de 2026/)
    expect(within(items[1]!).queryByRole('link')).toBeNull()
    expect(items[1]!.textContent).toContain('Zé')
    expect(section().textContent).toContain('Valores nunca aparecem.')
  })

  it('R6, R7: with nobody the section does not show, and the page always links the form', () => {
    const { unmount } = render(
      <Providers>
        <Supporters list={[]} />
      </Providers>,
    )
    expect(screen.queryByRole('region', { name: 'Quem apoia' })).toBeNull()
    unmount()
    render(
      <Providers>
        <Support />
      </Providers>,
    )
    const ask = within(screen.getByRole('region', { name: 'Outras formas de ajudar' })).getByRole('link', { name: 'Apoia o projeto? Peça para aparecer aqui' })
    const url = new URL(ask.getAttribute('href')!)
    expect(url.hostname).toBe('github.com')
    expect(url.pathname.endsWith('/issues/new')).toBe(true)
    expect(url.searchParams.get('template')).toBe('supporter.yml')
  })

  it('R3: the repository file is read with the core rule', () => {
    expect(Array.isArray(SUPPORTERS)).toBe(true)
  })
})
