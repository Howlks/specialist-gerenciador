// Compare 2 or 3 items side by side (docs/specs/site/compare-items.md): the toggle on the cards, the bar, the /compare
// page with the real catalog, the address, the saved state and the texts.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ITEMS, type Item } from '@/lib/catalog'
import { COMPARE_ROUTE, compareRoute } from '@/lib/seo'
import { COMPARE_MAX, _reloadState, changeState, readState } from '@/lib/state'
import { STATE_KEY } from '@/lib/storage'
import { compare as texts } from '@/lib/i18n/texts/compare'
import { ItemCard, PlugButton } from '@/features/catalog/ItemCard'
import { CompareBar } from '@/features/compare/CompareBar'
import { ComparePage } from '@/features/compare/ComparePage'
import { idsFromSearch, sizeText } from '@/features/compare/compare-items'
import { sitemapXml } from '@/features/files/public-files'
import { titleOf } from '@/features/layout/PageTitle'
import { isBlocked } from '@/features/security/security'
import { metadata } from '@/app/(site)/compare/page'
import { EN, PT, Providers } from './support'

const nav = vi.hoisted(() => ({ path: '/' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.path,
}))

const ROOT = join(__dirname, '..', '..', '..')
const config = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))
const [a, b, c, d] = ITEMS.filter((m) => !isBlocked(m)).slice(0, 4) as [Item, Item, Item, Item]
const show = (ui: ReactNode) => render(<Providers>{ui}</Providers>)
const mark = (...ids: string[]) => act(() => changeState((e) => ({ ...e, compare: ids })))

describe('the address and the saved state (R2, R3, R5)', () => {
  it('?items= keeps only catalog ids, without repeats, at most 3, in the order of the link', () => {
    expect(idsFromSearch(`?items=${a.id},nao-existe,${b.id},${a.id}`)).toEqual([a.id, b.id])
    expect(idsFromSearch(`?items=${d.id},${c.id},${b.id},${a.id}`)).toEqual([d.id, c.id, b.id])
    expect(idsFromSearch('?lang=en')).toEqual([])
    expect(compareRoute([a.id, b.id])).toBe(`/compare?items=${a.id},${b.id}`)
    expect(COMPARE_MAX).toBe(3)
  })

  it('the saved list keeps only catalog ids, without repeats, at most 3', () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ compare: [a.id, 'nao-existe', a.id, b.id, c.id, d.id] }))
    _reloadState()
    expect(readState().compare).toEqual([a.id, b.id, c.id])
  })
})

describe('"Comparar" on the cards (R1, R2)', () => {
  it('marks and unmarks with aria-pressed, keeps the card closed, and refuses a 4th with a short message', () => {
    show(
      <>
        {[a, b, c, d].map((m) => (
          <ItemCard key={m.id} item={m} />
        ))}
      </>,
    )
    const toggle = (m: Item) => screen.getByRole('button', { name: `Comparar ${PT.name(m)}` })
    for (const m of [a, b, c]) fireEvent.click(toggle(m))
    expect(readState().compare).toEqual([a.id, b.id, c.id])
    expect(toggle(a).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(toggle(d))
    expect(readState().compare).toEqual([a.id, b.id, c.id])
    expect(toggle(d).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Dá para comparar até 3 itens. Tire um para marcar outro.')
    fireEvent.click(toggle(b))
    expect(readState().compare).toEqual([a.id, c.id])
    expect(toggle(b).getAttribute('aria-pressed')).toBe('false')
  })

  it('"Adicionar" is the same button on the card and on the page: a blocked item cannot go in (R7)', () => {
    const blocked = { ...a, security: { ...(a.security || {}), reviewed: { blocked: true, note: 'Motivo' } } } as Item
    show(<PlugButton item={blocked} />)
    const btn = screen.getByRole('button', { name: `${PT.name(a)}: Bloqueado pela curadoria: Motivo` }) as HTMLButtonElement
    expect(btn.disabled).toBe(true)
    fireEvent.click(btn)
    expect(readState().setup).toEqual([])
  })
})

describe('the bar (R3)', () => {
  const bar = () => screen.queryByRole('region', { name: 'Itens para comparar' })

  it('with one item it asks for one more; with two it links to /compare with both, in order', () => {
    show(<CompareBar />)
    expect(bar()).toBeNull()
    mark(a.id)
    expect(within(bar()!).getByText('Marque mais um para comparar.')).toBeTruthy()
    expect(within(bar()!).queryByRole('link')).toBeNull()
    mark(a.id, b.id)
    const go = within(bar()!).getByRole('link', { name: 'Comparar (2)' })
    expect(go.getAttribute('href')).toBe(compareRoute([a.id, b.id]))
    expect(within(bar()!).getAllByRole('listitem').map((li) => li.textContent)).toEqual([PT.name(a), PT.name(b)])
  })

  it('removes one, clears all, and is not on /compare', () => {
    const { unmount } = show(<CompareBar />)
    mark(a.id, b.id, c.id)
    fireEvent.click(within(bar()!).getByRole('button', { name: `Tirar ${PT.name(b)} da comparação` }))
    expect(readState().compare).toEqual([a.id, c.id])
    fireEvent.click(within(bar()!).getByRole('button', { name: 'Limpar a comparação' }))
    expect(readState().compare).toEqual([])
    expect(bar()).toBeNull()
    unmount()
    nav.path = COMPARE_ROUTE
    mark(a.id, b.id)
    show(<CompareBar />)
    expect(bar()).toBeNull()
    nav.path = '/'
  })
})

describe('the /compare page (R4 to R8)', () => {
  const rowNames = ['O que faz', 'Tipo', 'Selo', 'Peso no Claude', 'Tamanho para baixar', 'Onde roda', 'Funciona com', 'Sistema', 'No GitHub', 'No seu PC', 'Instalar']

  it('one column per valid id, header cells, a link to each item page, the rows in order', () => {
    history.replaceState(null, '', `/compare?items=${a.id},nao-existe,${b.id}`)
    show(<ComparePage />)
    const table = screen.getByRole('table', { name: `Comparação de ${PT.name(a)} e ${PT.name(b)}` })
    const cols = within(table).getAllByRole('columnheader')
    expect(cols).toHaveLength(3)
    expect(within(cols[1]!).getByRole('link', { name: PT.name(a) }).getAttribute('href')).toBe(`/items/${a.id}`)
    expect(within(table).getAllByRole('rowheader').map((th) => th.textContent)).toEqual(rowNames)
    const row = (name: string) => within(table).getByRole('rowheader', { name }).closest('tr')!
    expect(within(row('O que faz')).getAllByRole('cell')[0]!.textContent).toBe(PT.tx(a, 'what'))
    expect(within(row('Tipo')).getAllByRole('cell')[1]!.textContent).toBe(PT.kindL(b.kind))
    expect(within(row('No GitHub')).getAllByRole('cell')[0]!.textContent).toContain('estrelas · atualizado')
    // The install action is the card's: one "Adicionar" per column.
    expect(within(row('Instalar')).getAllByRole('button', { name: /^Adicionar .* ao setup$/ })).toHaveLength(2)
    expect(screen.getByRole('region', { name: /Tabela de comparação/ }).tabIndex).toBe(0)
    history.replaceState(null, '', '/')
  })

  it('"Tirar" drops a column from the address and the marked list; under 2 shows the empty state', () => {
    history.replaceState(null, '', `/compare?items=${a.id},${b.id}&lang=pt`)
    mark(a.id, b.id)
    show(<ComparePage />)
    fireEvent.click(screen.getByRole('button', { name: `Tirar ${PT.name(a)} da comparação` }))
    expect(location.pathname + location.search).toBe(`/compare?items=${b.id}&lang=pt`)
    expect(readState().compare).toEqual([b.id])
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText(/Marque 2 ou 3 itens com "Comparar"/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir para Explorar' }).getAttribute('href')).toBe('/explore')
    history.replaceState(null, '', '/')
  })

  it('without valid ids, the marked items can fill the page', () => {
    history.replaceState(null, '', '/compare?items=nao-existe')
    mark(c.id, d.id)
    show(<ComparePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Comparar os 2 marcados' }))
    expect(screen.getAllByRole('columnheader')).toHaveLength(3)
    expect(location.search).toBe(`?items=${c.id},${d.id}`)
    history.replaceState(null, '', '/')
  })

  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    history.replaceState(null, '', compareRoute([a.id, b.id, c.id]))
    show(<ComparePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Compare items' })).toBeTruthy()
    const table = screen.getByRole('table', { name: `Comparison of ${EN.name(a)}, ${EN.name(b)} and ${EN.name(c)}` })
    expect(within(table).getAllByRole('rowheader').map((th) => th.textContent)).toEqual([
      'What it does', 'Type', 'Seal', 'Load on Claude', 'Download size', 'Where it runs', 'Works with', 'Operating system', 'On GitHub', 'On your PC', 'Install',
    ])
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
    history.replaceState(null, '', '/')
  })
})

describe('size, title, metadata and sitemap (R4, R6)', () => {
  it('the download size in the page language', () => {
    expect(sizeText(0.4, PT)).toBe('Menos de 1 MB')
    expect(sizeText(12.4, PT)).toBe('12 MB')
    expect(sizeText(1536, PT)).toBe('1,5 GB')
    expect(sizeText(1536, EN)).toBe('1.5 GB')
  })

  it('the tab title, noindex, its canonical, and no sitemap entry', () => {
    expect(titleOf('/compare', PT, 'Specialist Agent')).toBe('Comparar itens · Specialist Agent')
    expect(titleOf('/compare', EN, 'Specialist Agent')).toBe('Compare items · Specialist Agent')
    expect(metadata.robots).toMatchObject({ index: false })
    expect(metadata.title).toBe('Compare items')
    expect(sitemapXml(config.marca.url, '2026-12-12')).not.toContain('/compare')
  })
})

it('every new text exists in both languages and does not promise safety (R9)', () => {
  const list = Object.values(texts)
  expect(list.length).toBeGreaterThan(20)
  for (const [pt, en] of list) {
    expect(pt && en).toBeTruthy()
    expect(`${pt} ${en}`).not.toMatch(/segur[oa]|\bsafe\b|\bsecure\b/i)
  }
})
