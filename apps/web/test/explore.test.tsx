// Explore: combinable filters in the URL, count for each value, clear all and typo-tolerant search.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToString } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { languageScript } from '@/lib/i18n/language-script'
import { filterWaitScript } from '@/features/explore/filter-script'
import { afterEach, describe, expect, it } from 'vitest'
import { emptyFilter } from '@specialist-agent/core/filters'
import { changeState } from '@/lib/state'
import { ITEM_ENTRIES, toSave } from '@/features/explore/filters'
import { Explore } from '@/features/explore/Explore'
import { PAGE_SIZE } from '@/features/explore/useShowMore'
import { Packs } from '@/features/packs/Packs'
import { PACKS, itemById } from '@/lib/catalog'
import { packRoute } from '@/lib/seo'
import { Providers } from './support'

const group = (name: RegExp) => screen.getByRole('group', { name: name })
const count = () => Number(/(\d+) projetos?/.exec(screen.getByText(/\d+ projetos?$|\d+ projetos? ·/).textContent || '')?.[1])

/** A small screen: the sheet's media query matches, and jsdom gets the <dialog> methods it lacks (an open attribute is enough). */
function smallScreen(): () => void {
  const original = window.matchMedia
  window.matchMedia = (media: string) => ({ ...original(media), matches: media.includes('max-width:880px') })
  const proto = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void }
  const { showModal, close } = proto
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
  return () => {
    window.matchMedia = original
    if (showModal) proto.showModal = showModal
    else delete proto.showModal
    if (close) proto.close = close
    else delete proto.close
  }
}

afterEach(() => history.replaceState(null, '', '/'))

describe('Explore tabs (explore-and-filters.md R35)', () => {
  it('Projetos and Packs, each with its count, link to their pages; the tab of the page is marked', () => {
    for (const [Screen, on] of [[Explore, 'Projetos'], [Packs, 'Packs']] as const) {
      const { unmount } = render(<Providers><Screen /></Providers>)
      const tabs = screen.getByRole('navigation', { name: 'Explorar' })
      const links = within(tabs).getAllByRole('link')
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Projetos' + ITEM_ENTRIES.length, '/explore'], ['Packs' + PACKS.length, '/packs']])
      expect(links.filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent?.replace(/\d+$/, ''))).toEqual([on])
      unmount()
    }
  })
})

describe('Explore', () => {
  it('checking values changes the list, the URL and the counts; clearing everything goes back to the start', async () => {
    render(<Providers><Explore /></Providers>)
    const before = count()
    const skill = within(group(/^Tipo$/)).getByRole('button', { name: /Skill/ })
    const n = Number(skill.textContent!.replace(/\D+/g, ''))
    fireEvent.click(skill)
    expect(count()).toBe(n)
    expect(location.search).toContain('kind=skill')
    // The other types keep their own count (they add up when checked).
    const plugin = within(group(/^Tipo$/)).getByRole('button', { name: /Plugin/ })
    fireEvent.click(plugin)
    expect(count()).toBeGreaterThan(n)
    expect(location.search).toMatch(/kind=skill%2Cplugin|kind=skill,plugin/)
    fireEvent.click(within(group(/^Sistema$/)).getByRole('button', { name: /^Mac/ }))
    expect(location.search).toContain('os=mac')
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpar tudo' })[0]!)
    expect(count()).toBe(before)
    expect(location.search).toBe('')
  })

  it('the score filter and order only exist with a measured skill (core/eval-score.md R11)', () => {
    const entry = ITEM_ENTRIES.find((e) => e.attrs.kind[0] === 'skill' && e.attrs.score === null)!
    const measured = ITEM_ENTRIES.some((e) => e.attrs.score !== null)
    const orders = () => screen.queryAllByRole('option', { name: 'Maior nota' }).length
    if (!measured) {
      const { unmount } = render(<Providers><Explore /></Providers>)
      expect(orders()).toBe(0)
      expect(screen.queryByLabelText('Nota medida')).toBeNull()
      unmount()
    }
    entry.attrs.score = 99
    try {
      render(<Providers><Explore /></Providers>)
      expect(orders()).toBeGreaterThan(0)
      fireEvent.change(screen.getByLabelText('Nota medida'), { target: { value: '50' } })
      expect(location.search).toContain('score=50')
      expect(count()).toBeGreaterThan(0)
      fireEvent.click(screen.getByRole('button', { name: /\+50 pontos ou mais/ }))
      expect(location.search).not.toContain('score')
    } finally {
      entry.attrs.score = null
    }
  })

  it('opens with the filter from the link and accepts typos in the search', async () => {
    history.replaceState(null, '', '/explore?ai=cursor&new=1')
    render(<Providers><Explore /></Providers>)
    const withCursor = ITEM_ENTRIES.filter((e) => e.attrs.target.includes('cursor')).length
    expect(count()).toBe(withCursor)
    expect(within(group(/^Funciona com$/)).getByRole('button', { name: /Cursor/, pressed: true })).toBeTruthy()
    act(() => history.replaceState(null, '', '/explore'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'playwrite' } })
    expect(screen.getAllByRole('button', { name: /Playwright MCP/ }).length).toBeGreaterThan(0)
    expect(location.search).toContain('q=playwrite')
  })

  it('the filter saved in this browser comes back and also appears in the URL (the copied link shows the screen)', () => {
    act(() => changeState((e) => ({ ...e, f: toSave({ ...emptyFilter(), f: { os: ['linux'] }, fits: true }) })))
    render(<Providers><Explore /></Providers>)
    expect(within(group(/^Sistema$/)).getByRole('button', { name: /^Linux/, pressed: true })).toBeTruthy()
    expect(location.search).toContain('os=linux')
    expect(location.search).toContain('fits=1')
  })

  it('a group closed by default opens when the link or the saved filter checks one of its values', () => {
    const details = (g: string) => screen.getByText(g, { selector: 'summary span' }).closest('details')!
    history.replaceState(null, '', '/explore?cat=design&security=ok')
    const { unmount } = render(<Providers><Explore /></Providers>)
    expect(details('Categoria').open).toBe(true)
    expect(details('Segurança').open).toBe(true)
    expect(details('Licença').open).toBe(false)
    unmount()
    history.replaceState(null, '', '/explore')
    act(() => changeState((e) => ({ ...e, f: toSave({ ...emptyFilter(), f: { media: ['video'] } }) })))
    render(<Providers><Explore /></Providers>)
    expect(details('Vídeo e prévia').open).toBe(true)
    expect(details('Categoria').open).toBe(false)
  })

  it('the site never offers the `update` status: no chip, and a link with it is rewritten without it', () => {
    history.replaceState(null, '', '/explore?status=update,not-installed&lang=pt')
    render(<Providers><Explore /></Providers>)
    const status = group(/^No meu computador$/)
    expect(within(status).getAllByRole('button').map((b) => b.textContent?.replace(/\d+$/, ''))).toEqual(['Instalado', 'Não instalado'])
    expect(within(status).getByRole('button', { name: /^Não instalado/, pressed: true })).toBeTruthy()
    expect(location.search).toBe('?lang=pt&status=not-installed')
  })

  it('a link with an old category id opens without it, and an old status value is dropped (english-names R23)', () => {
    history.replaceState(null, '', '/explore?cat=codigo,games&status=instalado&lang=pt')
    render(<Providers><Explore /></Providers>)
    expect(location.search).toBe('?lang=pt&cat=games')
  })

  it('the search, the count and the active filters share the stuck bar; the filter column is in the HTML (R15, R26)', () => {
    const html = renderToString(<Providers><Explore /></Providers>)
    // The generated HTML is in English (site/language.md R4).
    expect(html).toMatch(/<aside[^>]*aria-label="Filters"/)
    expect(html).not.toContain('<dialog')
    history.replaceState(null, '', '/explore?os=mac')
    render(<Providers><Explore /></Providers>)
    const bar = screen.getByRole('search')
    expect(within(bar).getByRole('searchbox', { name: 'Buscar projetos' })).toBeTruthy()
    expect(within(bar).getByText(`${count()} projetos`)).toBeTruthy()
    expect(within(bar).getByRole('group', { name: 'Filtros ativos' })).toBeTruthy()
    expect(screen.getByRole('complementary', { name: 'Filtros' })).toBeTruthy()
  })

  it('the count is announced politely once the change stops, never on open (R29)', async () => {
    history.replaceState(null, '', '/explore?os=mac')
    render(<Providers><Explore /></Providers>)
    const status = within(screen.getByRole('search')).getByRole('status')
    expect(status.textContent).toBe('')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'claude' } })
    expect(status.textContent).toBe('')
    await waitFor(() => expect(status.textContent).toBe(`${count()} projetos encontrados`))
  })

  it('a chip removes its filter; "Limpar tudo" shows with two or more things on (R11, R28)', () => {
    history.replaceState(null, '', '/explore?os=mac&kind=skill')
    render(<Providers><Explore /></Providers>)
    const active = () => within(screen.getByRole('group', { name: 'Filtros ativos' }))
    expect(active().getByRole('button', { name: 'Limpar tudo' })).toBeTruthy()
    fireEvent.click(active().getByRole('button', { name: 'Remover filtro Mac' }))
    expect(location.search).not.toContain('os=')
    expect(location.search).toContain('kind=skill')
    expect(active().queryByRole('button', { name: 'Remover filtro Mac' })).toBeNull()
    expect(active().queryByRole('button', { name: 'Limpar tudo' })).toBeNull()
    // The focus goes to the next chip, not back to the top of the page.
    expect(document.activeElement).toBe(active().getByRole('button', { name: 'Remover filtro Skill' }))
    fireEvent.click(active().getByRole('button', { name: 'Remover filtro Skill' }))
    expect(screen.queryByRole('group', { name: 'Filtros ativos' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  })

  it('on a small screen "Filtros (n)" opens the sheet; Esc closes it and the focus goes back to the button (R27)', () => {
    const restore = smallScreen()
    try {
      history.replaceState(null, '', '/explore?os=mac&kind=skill')
      render(<Providers><Explore /></Providers>)
      expect(screen.queryByRole('complementary', { name: 'Filtros' })).toBeNull()
      const n = count()
      const button = screen.getByRole('button', { name: 'Filtros (2)' })
      expect(button.getAttribute('aria-expanded')).toBe('false')
      fireEvent.click(button)
      const sheet = screen.getByRole('dialog', { name: 'Filtros (2)' })
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(within(sheet).getByRole('button', { name: `Ver ${n} resultados` })).toBeTruthy()
      expect(within(sheet).getByRole('combobox', { name: 'Ordenar por' })).toBeTruthy()
      expect(document.documentElement.style.overflow).toBe('hidden')
      fireEvent.keyDown(sheet, { key: 'Escape' })
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(sheet.hasAttribute('open')).toBe(false)
      expect(document.activeElement).toBe(button)
      expect(document.documentElement.style.overflow).toBe('')
      // "Limpar" in the sheet clears the filters and keeps the search.
      fireEvent.click(button)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Limpar' }))
      expect(screen.getByRole('button', { name: 'Filtros' })).toBeTruthy()
      expect(location.search).toBe('')
    } finally {
      cleanup()
      restore()
    }
  })

  it('the pre-paint script marks html.js, which the CSS uses to swap the column for the "Filtros" button on a small screen', () => {
    document.documentElement.classList.remove('js')
    history.replaceState(null, '', '/explore?lang=pt')
    new Function(languageScript())()
    expect(document.documentElement.classList.contains('js')).toBe(true)
  })

  it('a filter from the link or the saved one hides the list before the first paint, until it is on the screen (R32)', () => {
    const root = document.documentElement
    const wait = (url: string) => {
      root.classList.remove('filter-wait')
      history.replaceState(null, '', url)
      new Function(filterWaitScript())()
      return root.classList.contains('filter-wait')
    }
    expect(wait('/explore?lang=en&item=x')).toBe(false)
    expect(wait('/setup?os=mac')).toBe(false)
    expect(wait('/packs?theme=games')).toBe(true)
    act(() => changeState((e) => ({ ...e, f: toSave({ ...emptyFilter(), f: { os: ['linux'] } }) })))
    expect(wait('/explore')).toBe(true)
    expect(wait('/explore?os=mac')).toBe(true)
    render(<Providers><Explore /></Providers>)
    expect(root.classList.contains('filter-wait')).toBe(false)
  })

  it('a search shows the packs it finds in a row above the items, each a link to its page; no search, no row (R34)', () => {
    history.replaceState(null, '', '/explore?q=react&lang=pt')
    const { unmount } = render(<Providers><Explore /></Providers>)
    const row = screen.getByRole('heading', { level: 2, name: 'Packs para "react"' }).parentElement!
    const links = within(row).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    expect(links.length).toBeLessThanOrEqual(3)
    expect(links[0]).toBe(within(row).getByRole('link', { name: PACKS.find((p) => p.id === 'agencia')!.name }))
    expect(links[0]!.getAttribute('href')).toBe(packRoute('agencia'))
    // The synonyms bring the front-end items: React is not written in Frontend Design, but it is a site and design item.
    expect(screen.getAllByRole('button', { name: new RegExp(itemById('frontend-design')!.name) }).length).toBeGreaterThan(0)
    unmount()
    history.replaceState(null, '', '/explore?lang=pt')
    render(<Providers><Explore /></Providers>)
    expect(screen.queryByRole('heading', { name: /^Packs para/ })).toBeNull()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzqxj' } })
    expect(screen.queryByRole('heading', { name: /^Packs para/ })).toBeNull()
  })

  it('each requested group appears in the panel', () => {
    render(<Providers><Explore /></Providers>)
    for (const g of ['No meu computador', 'Tipo', 'Funciona com', 'Para que serve', 'Sistema', 'Placa de vídeo', 'Segurança', 'Vídeo e prévia', 'Licença', 'Linguagem do código', 'Tamanho para baixar', 'Internet', 'Conta ou chave']) {
      expect(screen.getByText(g, { selector: 'summary span' }), g).toBeTruthy()
    }
    expect(screen.getByRole('checkbox', { name: /Roda no meu PC/ })).toBeTruthy()
    const order = screen.getByRole('combobox', { name: 'Ordenar por' })
    expect(within(order).getAllByRole('option').map((o) => o.textContent)).toEqual(expect.arrayContaining(['Relevância', 'Mais estrelas', 'Atualizados há pouco', 'Menores primeiro', 'Nome (A a Z)']))
  })
})

describe('Explore: 24 cards at a time (R38)', () => {
  const cards = (c: HTMLElement) => c.querySelectorAll('article').length
  afterEach(() => history.replaceState(null, '', '/'))

  it('the page shows 24, and "Mostrar mais" adds the next ones with the focus on the first', () => {
    const { container } = render(<Providers><Explore /></Providers>)
    const total = count()
    expect(total).toBeGreaterThan(48)
    expect(cards(container)).toBe(24)
    expect(screen.getByText(`Mostrando 24 de ${total}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais 24' }))
    expect(cards(container)).toBe(48)
    const first = container.querySelectorAll('article')[24]!
    expect(first.contains(document.activeElement)).toBe(true)
  })

  it('going back finds the same number of cards; another filter starts at 24', () => {
    const first = render(<Providers><Explore /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais 24' }))
    first.unmount()
    const { container } = render(<Providers><Explore /></Providers>)
    expect(cards(container)).toBe(48)
    fireEvent.click(within(group(/^Tipo$/)).getByRole('button', { name: /Skill/ }))
    expect(cards(container)).toBe(Math.min(24, count()))
    fireEvent.click(within(group(/^Tipo$/)).getByRole('button', { name: /Skill/ }))
  })
  it('the CSS that hides the rest before the first paint has the same number as the page size', () => {
    expect(readFileSync(join(__dirname, '../src/features/explore/Explore.module.css'), 'utf8')).toContain(`.whole article:nth-child(n+${PAGE_SIZE + 1})`)
  })
})

describe('Packs', () => {
  const shown = () => [...document.querySelectorAll('article[id^="pack-"]')].map((a) => a.id.slice(5))

  it('the search applies to the packs and goes to the URL as q; with it, one grid instead of the groups (R1, R2, R17)', async () => {
    render(<Providers><Packs /></Providers>)
    const all = shown().length
    expect(document.querySelectorAll('h3 > i').length).toBeGreaterThan(1)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar packs' }), { target: { value: 'andriod' } })
    expect(shown()).toContain('reversa-android')
    expect(shown().length).toBeLessThan(all)
    expect(new URLSearchParams(location.search).get('q')).toBe('andriod')
    expect(document.querySelectorAll('h3 > i')).toHaveLength(0)
    // The count is heard once the typing stops (R19).
    const n = shown().length
    await waitFor(() => expect(screen.getAllByRole('status').map((s) => s.textContent)).toContainEqual(n === 1 ? '1 pack encontrado' : `${n} packs encontrados`))
  })

  it('only the first card of the list, grouped or not, loads its cover at once (pack-cover.md R5)', () => {
    render(<Providers><Packs /></Providers>)
    const eager = () => [...document.querySelectorAll('img[data-cover][fetchpriority="high"]')].map((i) => i.closest('article')!.id)
    expect(eager()).toEqual([document.querySelector('article[id^="pack-"]')!.id])
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar packs' }), { target: { value: 'andriod' } })
    expect(eager()).toEqual([document.querySelector('article[id^="pack-"]')!.id])
  })
  it('no filter column, sort order, "Filtros" button or copy link: the search field and the theme chips only (R20)', () => {
    render(<Providers><Packs /></Providers>)
    expect(screen.getAllByRole('searchbox')).toHaveLength(1)
    expect(screen.getByRole('group', { name: 'Filtrar packs por tema' })).toBeTruthy()
    expect(screen.queryByRole('complementary', { name: 'Filtros' })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Filtros/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Copiar/ })).toBeNull()
    expect(screen.queryByText('Para que serve', { selector: 'summary span' })).toBeNull()
  })

  it('a filter, a sort order or "projetos novos" from an Explore link is dropped and leaves the URL; q, theme and lang stay (R3)', () => {
    history.replaceState(null, '', '/packs?use=security&order=newest&new=1&q=video&lang=pt&theme=media')
    render(<Providers><Packs /></Providers>)
    expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({ q: 'video', lang: 'pt', theme: 'media' })
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('video')
  })

  it('with no pack found, "Limpar tudo" clears the search and the theme (R19)', () => {
    render(<Providers><Packs /></Providers>)
    fireEvent.click(within(screen.getByRole('group', { name: 'Filtrar packs por tema' })).getAllByRole('button')[1]!)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzzqqqqxxxx' } })
    expect(shown()).toHaveLength(0)
    expect(screen.getByText('Nada com esses filtros.', { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar tudo' }))
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
    expect(location.search).toBe('')
    expect(document.querySelectorAll('h3 > i').length).toBeGreaterThan(1)
  })

  it('the theme goes to the URL, and a link with a theme opens with only that theme', () => {
    const { unmount } = render(<Providers><Packs /></Providers>)
    const themes = screen.getByRole('group', { name: 'Filtrar packs por tema' })
    const chip = within(themes).getAllByRole('button')[1]!
    fireEvent.click(chip)
    const theme = new URLSearchParams(location.search).get('theme')
    expect(theme).toBeTruthy()
    fireEvent.click(within(themes).getAllByRole('button')[0]!)
    expect(location.search).not.toContain('theme=')
    unmount()
    history.replaceState(null, '', `/packs?theme=${theme}`)
    render(<Providers><Packs /></Providers>)
    const shown = [...document.querySelectorAll('article[id^="pack-"]')].map((a) => a.id.slice(5))
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.every((id) => PACKS.find((p) => p.id === id)?.theme === theme)).toBe(true)
    expect(location.search).toBe(`?theme=${theme}`)
  })
})
