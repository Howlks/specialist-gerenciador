// Explore: combinable filters in the URL, count for each value, clear all and typo-tolerant search.
import { renderToString } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { languageScript } from '@/lib/i18n/language-script'
import { afterEach, describe, expect, it } from 'vitest'
import { emptyFilter } from '@specialist-agent/core/filters'
import { changeState } from '@/lib/state'
import { ITEM_ENTRIES, toSave } from '@/features/explore/filters'
import { Explore } from '@/features/explore/Explore'
import { Packs } from '@/features/packs/Packs'
import { PACKS } from '@/lib/catalog'
import { Providers } from './support'

const group = (name: RegExp) => screen.getByRole('group', { name: name })
const count = () => Number(/(\d+) projetos?/.exec(screen.getByText(/\d+ projetos?$|\d+ projetos? ·/).textContent || '')?.[1])

afterEach(() => history.replaceState(null, '', '/'))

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

  it('the site never offers the `atualizar` status: no chip, and a link with it is rewritten without it', () => {
    history.replaceState(null, '', '/explore?status=atualizar,nao&lang=pt')
    render(<Providers><Explore /></Providers>)
    const status = group(/^No meu computador$/)
    expect(within(status).getAllByRole('button').map((b) => b.textContent?.replace(/\d+$/, ''))).toEqual(['Instalado', 'Não instalado'])
    expect(within(status).getByRole('button', { name: /^Não instalado/, pressed: true })).toBeTruthy()
    expect(location.search).toBe('?lang=pt&status=nao')
  })

  it('the panel comes open in the HTML; on a small screen it is closed once the page is ready (R15)', () => {
    const box = () => screen.getByText('Filtros', { selector: 'summary' }).closest('details')!
    const html = renderToString(<Providers><Explore /></Providers>)
    expect(html).toMatch(/<details class="[^"]*caixa[^"]*" open="">/)
    expect(html).not.toContain('data-pronto')
    const original = window.matchMedia
    window.matchMedia = (media: string) => ({ ...original(media), matches: true })
    try {
      render(<Providers><Explore /></Providers>)
      expect(box().open).toBe(false)
      expect(box().hasAttribute('data-pronto')).toBe(true)
    } finally {
      window.matchMedia = original
    }
    cleanup()
    render(<Providers><Packs /></Providers>)
    expect(box().open).toBe(true)
    expect(box().hasAttribute('data-pronto')).toBe(true)
  })

  it('the pre-paint script marks html.js, which the CSS uses to hide the panel body until the page is ready', () => {
    document.documentElement.classList.remove('js')
    history.replaceState(null, '', '/explore?lang=pt')
    new Function(languageScript())()
    expect(document.documentElement.classList.contains('js')).toBe(true)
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

describe('Packs', () => {
  it('the search and the filters apply to the packs, in the URL', () => {
    render(<Providers><Packs /></Providers>)
    const all = document.querySelectorAll('article[id^="pack-"]').length
    fireEvent.click(within(group(/^Para que serve$/)).getByRole('button', { name: /^Segurança/ }))
    const security = document.querySelectorAll('article[id^="pack-"]').length
    expect(security).toBeGreaterThan(0)
    expect(security).toBeLessThan(all)
    expect(location.search).toContain('use=seguranca')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'andriod' } })
    expect(document.getElementById('pack-reversa-android')).toBeTruthy()
    expect(document.querySelectorAll('article[id^="pack-"]').length).toBeLessThan(security)
  })

  it('the `newest` sort order and the new-projects box from the link are dropped: the packs stay grouped by theme', () => {
    history.replaceState(null, '', '/packs?order=newest&new=1&lang=pt')
    render(<Providers><Packs /></Providers>)
    expect(location.search).toBe('?lang=pt')
    expect((screen.getByRole('combobox', { name: 'Ordenar por' }) as HTMLSelectElement).value).toBe('relevance')
    expect(document.querySelectorAll('h3 > i').length).toBeGreaterThan(1)
    expect(screen.queryByRole('button', { name: /Copiar/ })).toBeNull()
  })

  it('the theme goes to the URL, and a link with a theme opens with only that theme', () => {
    const { unmount } = render(<Providers><Packs /></Providers>)
    const themes = screen.getByRole('group', { name: 'Filtrar packs por tema' })
    const chip = within(themes).getAllByRole('button')[1]!
    fireEvent.click(chip)
    const theme = new URLSearchParams(location.search).get('theme')
    expect(theme).toBeTruthy()
    expect(screen.getByRole('button', { name: /Copiar/ })).toBeTruthy()
    fireEvent.click(within(themes).getAllByRole('button')[0]!)
    expect(location.search).not.toContain('theme=')
    unmount()
    history.replaceState(null, '', `/packs?theme=${theme}`)
    render(<Providers><Packs /></Providers>)
    const shown = [...document.querySelectorAll('article[id^="pack-"]')].map((a) => a.id.slice(5))
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.every((id) => PACKS.find((p) => p.id === id)?.tema === theme)).toBe(true)
    expect(location.search).toBe(`?theme=${theme}`)
  })
})
