/** @vitest-environment jsdom */
// Community in the window (community.md R5 to R13): "Da comunidade" and "Em alta esta semana" in Discover, the
// Community and GitHub links in the sidebar, and no outside request from the window.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { sealMarks } from '@specialist-agent/core/filters'
import { App } from '../../src/interface/src/App'
import communitySource from '../../src/interface/src/features/discover/Community.tsx?raw'
import sideFootSource from '../../src/interface/src/features/shell/SideFoot.tsx?raw'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { DEMO_TRENDING, demoCommunity } from '../../src/interface/src/api/demo/data'
import { securityLevel } from '../../src/interface/src/lib/catalog'
import { AppProvider } from '../../src/interface/src/state/context'
import { installedIds } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { BootData, CommunityFeed } from '../../src/shared/types'

type Boot = BootData
const listeners: Record<string, (d: unknown) => void> = {}

async function mount(change: (boot: Boot) => void = () => undefined, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const on = api.on.bind(api)
  api.on = ((ev: string, fn: (d: unknown) => void) => {
    listeners[ev] = fn
    return on(ev as never, fn as never)
  }) as typeof api.on
  const install = vi.spyOn(api, 'install')
  const boot = await api.boot()
  change(boot)
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { store, install, boot }
}

async function toDiscover() {
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Descobrir|Discover/ }))
  await screen.findByRole('heading', { level: 1, name: /Descobrir|Discover/ })
}

const section = (name: string) => screen.getByRole('region', { name })
const card = (title: string) => screen.getByRole('article', { name: title })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('Da comunidade (R5 to R7)', () => {
  test('read-only cards: title, author, items with their catalog seal and the progress', async () => {
    const { store } = await mount()
    await toDiscover()
    const box = section('Da comunidade')
    expect(within(box).getAllByRole('article')).toHaveLength(3)
    const design = card('Design de interface caprichado')
    expect(within(design).getByText('por @ana-dev')).toBeTruthy()
    const byId = store.get().byId
    const ok = demoCommunity().packs[0]!.items.filter((id) => sealMarks(byId[id], securityLevel(byId[id])).includes('ok')).length
    expect(ok).toBeGreaterThan(0)
    expect(within(design).getAllByText('Analisado')).toHaveLength(ok)
    expect(within(design).getByRole('link', { name: /Ver no GitHub/ }).getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador/issues/31')
    // A pack with no valid login shows no author; a pack for advanced use is marked.
    expect(within(card('Dublagem em casa')).queryByText(/^por @/)).toBeNull()
    expect(within(card('Engenharia reversa de apps Android')).getByText('Uso avançado')).toBeTruthy()
    expect(within(card('Dublagem em casa')).getAllByText('Revise antes').length).toBeGreaterThan(0)
    // No avatar image: it would be a request to another site (R12).
    expect(document.querySelector('img[src*="githubusercontent"]')).toBeNull()
  })

  test('an item with the risco seal marks the card; ids outside the catalog are dropped and an empty pack is hidden', async () => {
    const extra: CommunityFeed['packs'][number] = { number: 99, title: 'Só itens que saíram', author: { login: 'x', avatar: '' }, url: 'https://github.com/x/y/issues/99', createdAt: '', items: ['nao-existe'] }
    await mount((boot) => {
      const frida = boot.catalog.items.find((m) => m.id === 'frida')!
      frida.security = { ...frida.security!, level: 'risk' }
      const c = demoCommunity()
      boot.community = { ...c, packs: [extra, { ...c.packs[1]!, items: [...c.packs[1]!.items, 'nao-existe'] }] }
    })
    await toDiscover()
    expect(within(section('Da comunidade')).getAllByRole('article')).toHaveLength(1)
    const re = card('Engenharia reversa de apps Android')
    expect(within(re).getByText('Um item deste pack não passou na análise de segurança.')).toBeTruthy()
    expect(within(re).getByText('Risco')).toBeTruthy()
    expect(within(re).getAllByRole('listitem')).toHaveLength(3)
  })

  test('"Instalar o que falta" opens the usual plan with only the missing items and installs nothing by itself', async () => {
    const { store, install } = await mount()
    await toDiscover()
    const have = installedIds(store.get().scan.entries, 'claude')
    const missing = demoCommunity().packs[0]!.items.filter((id) => !have.has(id))
    expect(missing.length).toBeGreaterThan(0)
    expect(missing.length).toBeLessThan(4)
    fireEvent.click(within(card('Design de interface caprichado')).getByRole('button', { name: `Instalar o que falta (${missing.length})` }))
    expect(store.get().modal).toMatchObject({ type: 'plan', ids: missing, from: 'app' })
    expect(install).not.toHaveBeenCalled()
  })

  test('clicking an item opens its drawer', async () => {
    const { store } = await mount()
    await toDiscover()
    fireEvent.click(within(card('Dublagem em casa')).getAllByRole('button')[0]!)
    expect(store.get().drawer).toBeTruthy()
  })

  test('a newer file from the agent (the community event) updates the section', async () => {
    await mount()
    await toDiscover()
    const c = demoCommunity()
    act(() => listeners.community!({ ...c, generatedAt: '2026-12-04T00:00:00Z', packs: [c.packs[2]!] }))
    expect(within(section('Da comunidade')).getAllByRole('article')).toHaveLength(1)
    act(() => listeners.community!({ version: 1, generatedAt: '2026-12-05T00:00:00Z', packs: [] }))
    expect(screen.queryByRole('region', { name: 'Da comunidade' })).toBeNull()
  })
})

/** Only the sample weekly gains: the catalog's own `trending` changes with every weekly update. */
const sampleGainsOnly = (boot: Boot) => {
  for (const m of boot.catalog.items) if (DEMO_TRENDING[m.id] == null) delete m.trending
}

describe('Em alta esta semana (R8, R9)', () => {
  test('up to 6 items by weekly gain, with the gain, and Install opens the plan', async () => {
    const { store, install } = await mount(sampleGainsOnly)
    await toDiscover()
    const box = section('Em alta esta semana')
    // The section title is an h2 and each item card an h3 below it, like the pack cards.
    expect(within(box).getByRole('heading', { level: 2, name: 'Em alta esta semana' })).toBeTruthy()
    expect(within(box).queryAllByRole('heading', { level: 2 })).toHaveLength(1)
    const titles = within(box).getAllByRole('article').map((a) => a.querySelector('h3')!.textContent)
    const byId = store.get().byId
    const top = Object.entries(DEMO_TRENDING)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => byId[id]!.name)
    expect(titles).toEqual(top)
    expect(within(box).getByText('+1,8 mil estrelas na semana')).toBeTruthy()
    const have = installedIds(store.get().scan.entries, 'claude')
    const first = Object.entries(DEMO_TRENDING)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => id)
      .find((id) => !have.has(id))!
    const item = within(box).getAllByRole('article').find((a) => a.querySelector('h3')!.textContent === byId[first]!.name)!
    fireEvent.click(within(item).getByRole('button', { name: 'Instalar' }))
    expect(store.get().modal).toMatchObject({ type: 'plan', ids: [first] })
    expect(install).not.toHaveBeenCalled()
  })

  test('with no weekly gain in the catalog the section is hidden; the trending order stays in the bar', async () => {
    await mount((boot) => {
      for (const m of boot.catalog.items) delete m.trending
    })
    await toDiscover()
    expect(screen.queryByRole('region', { name: 'Em alta esta semana' })).toBeNull()
    expect(screen.getByRole('option', { name: 'Em alta na semana' })).toBeTruthy()
  })

  test('a filter or a search hides both sections, so the filtered list comes first', async () => {
    await mount()
    await toDiscover()
    expect(section('Da comunidade')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'voice' } })
    expect(screen.queryByRole('region', { name: 'Da comunidade' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Em alta esta semana' })).toBeNull()
  })
})

describe('sidebar links (R10 to R12)', () => {
  // The sidebar link is the one with the screen reader sentence.
  const foot = () => screen.getAllByRole('link', { name: /^GitHub/ }).find((a) => /navegador|browser/.test(a.textContent || ''))!

  test('GitHub with the feed counts in the short form and whole numbers for screen readers; Community opens <site>/community', async () => {
    await mount()
    expect(foot().getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador')
    // Intl puts a no-break space in the short form.
    expect(foot().textContent!.replace(/\s/g, ' ')).toContain('1,2 mil')
    expect(foot().textContent).toContain('56 forks')
    expect(foot().textContent).toContain('1.234 estrelas, 56 forks. Abre no navegador.')
    expect(screen.getByRole('link', { name: /Comunidade/ }).getAttribute('href')).toBe('https://specialistagent.com.br/community')
  })

  test('without counts only "GitHub" shows, never a 0; an invalid repo falls back to the product repository', async () => {
    await mount((boot) => {
      boot.feed = { ...boot.feed, github: { repo: 'javascript:alert(1)', stars: null, forks: -3 as never } }
    }, 'en')
    expect(foot().getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador')
    expect(foot().textContent).toBe('GitHub. Opens in the browser.')
  })

  test('one fork is singular in the visible text, in both languages', async () => {
    for (const lang of ['pt', 'en'] as const) {
      await mount((boot) => {
        boot.feed = { ...boot.feed, github: { repo: 'Howlks/specialist-gerenciador', stars: null, forks: 1 } }
      }, lang)
      expect(foot().textContent).toContain('1 fork')
      expect(foot().textContent).not.toMatch(/1 forks/)
      cleanup()
    }
  })

  test('the window asks nothing from GitHub or any other site: no fetch, and the source has no api.github.com', async () => {
    const fetchSpy = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchSpy)
    try {
      const { store } = await mount()
      await toDiscover()
      expect(store.get().community.packs.length).toBeGreaterThan(0)
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
    for (const src of [communitySource, sideFootSource]) expect(src).not.toMatch(/api\.github\.com|fetch\(/)
  })
})
