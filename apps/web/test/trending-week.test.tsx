// "Em alta na semana" on Explore and the Amazon Associates line (docs/specs/site/trending-week.md).
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Item } from '@/lib/catalog'
import { ITEMS } from '@/lib/catalog'
import { common } from '@/lib/i18n/texts/common'
import { explore } from '@/lib/i18n/texts/explore'
import { changeState } from '@/lib/state'
import { Explore } from '@/features/explore/Explore'
import { TRENDING_SHOWN, trendingTop } from '@/features/explore/TrendingWeek'
import { Footer } from '@/features/layout/Footer'
import { PRODUCTS } from '@/features/recommended/products'
import { Support } from '@/features/support/Support'
import { Providers } from './support'

const item = (id: string, trending?: number, name = id) => ({ ...ITEMS[0]!, id, name, trending }) as Item
afterEach(() => history.replaceState(null, '', '/'))
// Explore renders the whole catalog: about 2 s a test alone, and several times that under a full check run. Each Explore
// test gets 60 s, and a wait inside one gets 30 s.
configure({ asyncUtilTimeout: 30000 })
const EXPLORE_MS = 60000

const strip = () => screen.queryByRole('region', { name: 'Em alta na semana' })

describe('the top of the week (R2)', () => {
  it('only a positive gain, most first, then by name, five at most', () => {
    const list = [item('a', 5), item('b', 0), item('c', -3), item('d'), item('e', 9), item('g', 5, 'Alpha'), item('h', 1), item('i', 2), item('j', 3)]
    expect(trendingTop(list).map((m) => m.id)).toEqual(['e', 'a', 'g', 'j', 'i'])
    expect(TRENDING_SHOWN).toBe(5)
    expect(trendingTop([item('b', 0), item('d')])).toEqual([])
  }, 20000)
})

describe('on Explore (R1 to R4)', () => {
  it('shows in the default view with the real catalog: links to the item pages, the gain, and the support link', async () => {
    render(<Providers><Explore /></Providers>)
    const box = await waitFor(() => strip()!)
    const rows = within(box).getAllByRole('listitem')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThanOrEqual(TRENDING_SHOWN)
    const first = within(rows[0]!).getByRole('link')
    expect(first.getAttribute('href')).toMatch(/^\/items\//)
    expect(rows[0]!.textContent).toMatch(/^\S.*\+\S+(\smil)?\sestrelas$/)
    expect(within(box).getByRole('link', { name: 'Apoiar o projeto' }).getAttribute('href')).toBe('/support')
  }, EXPLORE_MS)

  it('"Ver todos em alta" sorts the list by trending and the strip leaves', async () => {
    render(<Providers><Explore /></Providers>)
    const box = await waitFor(() => strip()!)
    fireEvent.click(within(box).getByRole('button', { name: 'Ver todos em alta' }))
    await waitFor(() => expect(strip()).toBeNull())
    expect((screen.getByRole('combobox', { name: /ordenar|ordem/i }) as HTMLSelectElement).value).toBe('trending')
  }, EXPLORE_MS)

  it('a search hides it', async () => {
    render(<Providers><Explore /></Providers>)
    await waitFor(() => expect(strip()).not.toBeNull())
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'claude' } })
    await waitFor(() => expect(strip()).toBeNull())
  }, EXPLORE_MS)

  it('in English', async () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><Explore /></Providers>)
    const box = await waitFor(() => screen.getByRole('region', { name: 'Trending this week' }))
    expect(box.textContent).toMatch(/\+\S+\sstars/)
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  }, EXPLORE_MS)
})

describe('the Amazon Associates line (R5)', () => {
  it('shows in the footer and on /support only with an Amazon tag', () => {
    const line = 'Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas.'
    const { unmount } = render(<Providers><Footer /></Providers>)
    expect(document.body.textContent).not.toContain(line)
    unmount()
    const products = PRODUCTS.slice(0, 1).map((p) => ({ ...p, program: 'amazon-br', affiliate: true }))
    const footer = render(<Providers><Footer products={products} /></Providers>)
    expect(document.body.textContent).toContain(line)
    footer.unmount()
    render(<Providers><Support products={products} /></Providers>)
    expect(document.body.textContent).toContain(line)
  })
})

it('the new texts exist in both languages and do not promise safety (R6)', () => {
  const texts = [...Object.entries(explore).filter(([k]) => k.startsWith('trend.')), ['foot.amazon', common['foot.amazon']] as const]
  expect(texts.length).toBe(7)
  for (const [, [pt, en]] of texts) {
    expect(pt && en).toBeTruthy()
    expect(`${pt} ${en}`).not.toMatch(/segur[oa]|\bsafe\b|\bsecure\b/i)
  }
})
