/** @vitest-environment jsdom */
// UX audit of Installed, Discover, Packs, the drawer and the plan: names for the screen reader, keyboard, empty states and
// text that does not hide the marks (installed-screen.md R16, R33; packs-screen.md R2, R5, R10, R17; discover-screen.md R2,
// R13, R18; drawer-and-media.md R12; install-plan-and-advanced-use.md R7, R10). Colors and CSS rules: tests/agent/ux-audit-styles.test.ts.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { Minis } from '../../src/interface/src/components/Minis'
import { SecuritySection } from '../../src/interface/src/features/drawer/SecuritySection'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState, type UiState } from '../../src/interface/src/state/store'
import type { Plan } from '../../src/shared/types'


type Boot = Awaited<ReturnType<ReturnType<typeof createDemoApi>['boot']>>

async function mount(over: (s: UiState) => Partial<UiState> = () => ({}), lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const initial = { ...initialState(await api.boot()), lang }
  const store = createStore({ ...initial, ...over(initial) })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store }
}

async function mountPart(ui: (boot: Boot) => React.ReactElement, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {ui(boot)}
    </AppProvider>,
  )
  return boot
}

const nav = (name: RegExp) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

describe('Installed (installed-screen.md)', () => {
  test('only the name is cut: the marks stay out of it and the full name goes in the title (R16)', async () => {
    await mount((s) => ({ scan: { ...s.scan, entries: s.scan.entries.map((e, i) => (i === 0 ? { ...e, enabled: false } : e)) } }))
    const tag = within(screen.getByRole('table')).getAllByText('desativado')[0]!
    const line = tag.parentElement!
    const name = line.querySelector('span[title]')!
    expect(name.getAttribute('title')).toBe(name.textContent)
    expect(name.textContent).toBeTruthy()
    expect(name.contains(tag)).toBe(false)
  })

  test('named chip groups, hidden column names, suggestion names and the row outline inside the table (R33)', async () => {
    await mount()
    expect(within(screen.getByRole('group', { name: 'Filtrar por situação' })).getByRole('button', { name: /^Todos/ })).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'Filtrar por tipo' })).getByRole('button', { name: /^Todos os tipos/ })).toBeTruthy()
    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Ativado' })).toBeTruthy()
    expect(within(table).getByRole('columnheader', { name: 'Ações' })).toBeTruthy()
    const cards = screen.getAllByRole('article')
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards.filter((c) => !c.hasAttribute('aria-label'))) {
      const title = card.querySelector('h2 > span')!.textContent!
      expect(screen.getAllByRole('article', { name: title })).toContain(card)
      expect(within(card).getByRole('button', { name: new RegExp(`^(Instalar|Completar): ${esc(title)}$`) })).toBeTruthy()
    }
  })

  test('a pack suggestion is named by the item it opens and by the pack (R33)', async () => {
    // One pack with only its first item missing: the suggestion is "Complete este pack", through that item.
    const { store } = await mount((s) => {
      const p = s.catalog.packs.find((x) => x.mods.length >= 2 && x.mods.every((id) => s.byId[id]))!
      const [first, ...rest] = p.mods
      const extra = rest.map((id, i) => ({ ...s.scan.entries[0]!, key: `test-pack-${i}`, itemId: id, name: id }))
      return {
        catalog: { ...s.catalog, packs: [p] },
        scan: { ...s.scan, entries: [...s.scan.entries.filter((e) => e.itemId !== first), ...extra] },
      }
    })
    const p = store.get().catalog.packs[0]!
    const item = store.get().byId[p.mods[0]!]!
    const card = screen.getByRole('article', { name: `${item.name}, do pack ${p.name}` })
    expect(within(card).getByRole('button', { name: `Completar: ${p.name}` })).toBeTruthy()
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(store.get().drawer).toMatchObject({ id: item.id })
  })
})

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('Discover (discover-screen.md)', () => {
  test('"Filtros" points to the panel it opens (R2)', async () => {
    await mount()
    nav(/Descobrir/)
    const button = await screen.findByRole('button', { name: /^Filtros/ })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toBeTruthy()
  })

  test('the card is named by its title and the button carries the item (R13)', async () => {
    await mount()
    nav(/Descobrir/)
    fireEvent.change(await screen.findByPlaceholderText(/Buscar/), { target: { value: 'context7' } })
    const card = screen.getAllByRole('article')[0]!
    const title = card.querySelector('h2 > span')!.textContent!
    expect(screen.getAllByRole('article', { name: title })).toContain(card)
    expect(within(card).getByRole('button', { name: `Instalar: ${title}` }).textContent).toBe('Instalar')
  })

  test('with no result, the empty state spans the grid and clears the search, keeping the order (R18)', async () => {
    const { store } = await mount()
    nav(/Descobrir/)
    fireEvent.change(await screen.findByRole('combobox', { name: 'Ordenar por' }), { target: { value: 'name' } })
    const order = store.get().filters.discover.order
    expect(order).toBe('name')
    const search = screen.getByPlaceholderText(/Buscar/)
    fireEvent.change(search, { target: { value: 'nada-casa-com-isto-zzz' } })
    const empty = screen.getByRole('heading', { name: 'Nada com esses filtros.' }).parentElement!
    const button = within(empty).getByRole('button', { name: 'Limpar tudo' })
    button.focus()
    fireEvent.click(button)
    expect(store.get().filters.discover.q).toBe('')
    expect(store.get().filters.discover.order).toBe(order)
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
    // The button is gone: the focus goes to the search, not to the page body.
    expect(button.isConnected).toBe(false)
    expect(document.activeElement).toBe(search)
  })

  test('with nothing filtered and no result, the empty state says the catalog is empty, with no button, in both languages (R18)', async () => {
    for (const [lang, text] of [
      ['pt', 'Nada no catálogo agora.'],
      ['en', 'Nothing in the catalog right now.'],
    ] as const) {
      await mount((s) => ({ catalog: { ...s.catalog, items: [] } }), lang)
      nav(lang === 'pt' ? /Descobrir/ : /Discover/)
      const empty = (await screen.findByRole('heading', { name: text })).parentElement!
      expect(within(empty).queryByRole('button')).toBeNull()
      cleanup()
    }
  })
})

describe('Packs (packs-screen.md)', () => {
  test('a stored theme with no pack left falls back to "Todos", inside the named group (R2)', async () => {
    const { store } = await mount((s) => ({ filters: { ...s.filters, packs: { theme: 'tema-que-saiu-do-catalogo' } } }))
    nav(/Packs/)
    const group = await screen.findByRole('group', { name: 'Filtrar por tema' })
    expect(within(group).getByRole('button', { name: /^Todos/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('article').length).toBe(store.get().catalog.packs.length)
  })

  test('the install button carries the pack name, and the foot wraps (R5)', async () => {
    await mount()
    nav(/Packs/)
    const cards = await screen.findAllByRole('article')
    let named = 0
    for (const card of cards) {
      const title = within(card).getByRole('heading', { level: 2 }).textContent!
      const button = within(card).queryByRole('button', { name: /^Instalar (o pack|o que falta \(\d+\)): / })
      if (!button) continue
      named++
      expect(button.getAttribute('aria-label')).toBe(`${button.textContent}: ${title}`)
    }
    expect(named).toBeGreaterThan(0)
  })

  test('an installed item of the pack says "Instalado" to the screen reader (R10)', () => {
    render(<Minis items={[{ key: 'a', label: 'Alfa', done: true }, { key: 'b', label: 'Beta' }]} doneLabel="Instalado" onPick={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Alfa (Instalado)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Beta' })).toBeTruthy()
  })

  test('with no pack, the empty state (R17)', async () => {
    await mount((s) => ({ catalog: { ...s.catalog, packs: [] } }))
    nav(/Packs/)
    expect(await screen.findByRole('heading', { name: 'Nenhum pack para mostrar.' })).toBeTruthy()
  })
})

describe('drawer security (drawer-and-media.md R12)', () => {
  test('each check result and a risk finding are named for the screen reader, in both languages', async () => {
    for (const lang of ['pt', 'en'] as const) {
      await mountPart((boot) => {
        const m = boot.catalog.items.find((x) => x.security)!
        const checks = [
          { id: 'origem', ok: true },
          { id: 'licenca', ok: false },
          { id: 'popular', ok: null },
        ]
        const findings = [{ id: 'sudo', level: 'risco' as const }]
        return <SecuritySection item={{ ...m, security: { ...m.security!, level: 'risco', checks, findings } }} />
      }, lang)
      const names = screen.getAllByRole('img').map((el) => el.getAttribute('aria-label'))
      expect(names).toEqual(lang === 'pt' ? ['Passou', 'Não passou', 'Sem dados', 'Risco'] : ['Passed', 'Failed', 'No data', 'Risk'])
      cleanup()
    }
  })
})

describe('install plan (install-plan-and-advanced-use.md)', () => {
  const plan = (boot: Boot, status: 'install' | 'skip'): Plan => {
    const m = boot.catalog.items[0]!
    return {
      steps: [{ k: 'exec', file: 'git', args: ['clone', 'https://github.com/x/y'] }],
      items: [{ id: m.id, name: m.name, status, reason: status === 'skip' ? 'Já instalado' : null, why: null }],
      prereqs: [],
      warnings: [],
      torch: 'cpu',
      base: '/casa/SpecialistAgent',
    }
  }

  test('the commands are a named region in the Tab order (R7)', async () => {
    await mountPart((boot) => <PlanModal plan={plan(boot, 'install')} from="app" />)
    const region = screen.getByRole('region', { name: 'Comandos do plano', hidden: true })
    expect(region.tagName).toBe('PRE')
    expect(region.getAttribute('tabindex')).toBe('0')
  })

  test('with every item skipped, the title says there is nothing to install, with the note and a plain button off (R10)', async () => {
    for (const lang of ['pt', 'en'] as const) {
      await mountPart((boot) => <PlanModal plan={plan(boot, 'skip')} from="app" />, lang)
      const dialog = screen.getByRole('dialog', { name: lang === 'pt' ? 'Nada para instalar' : 'Nothing to install' })
      expect(within(dialog).getByText(lang === 'pt' ? /Nenhum item deste plano vai ser instalado/ : /None of the items in this plan will be installed/)).toBeTruthy()
      expect((within(dialog).getByRole('button', { name: lang === 'pt' ? 'Instalar' : 'Install' }) as HTMLButtonElement).disabled).toBe(true)
      expect(within(dialog).queryByText(lang === 'pt' ? /Instalar 0/ : /Install 0/)).toBeNull()
      cleanup()
    }
  })
})
