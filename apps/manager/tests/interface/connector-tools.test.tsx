/** @vitest-environment jsdom */
// A connector's tools in the window drawer (docs/specs/core/connector-tools.md R6, R7; drawer-and-media.md R28): the
// author's list with its date and estimate before install; after install, the measured cost in place of the estimate,
// and the measured list only when its tools are not the listed ones.
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { MeasuredConnector } from '@specialist-agent/core/connector-tools'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'

const tools = [
  { name: 'browser_click', desc: 'Clica num elemento da página.', descEn: 'Clicks an element on the page.' },
  { name: 'browser_close', desc: 'Fecha o navegador.' },
]

async function mount({ lang = 'pt', measured, withList = true }: { lang?: 'pt' | 'en'; measured?: MeasuredConnector; withList?: boolean } = {}) {
  const api = createDemoApi()
  const boot = await api.boot()
  const base = initialState(boot)
  const model = boot.catalog.itens.find((m) => m.kind === 'mcp')!
  const item: CatalogItem = { ...model, id: 'zz-connector', name: 'Zz Connector', ...(withList ? { tools, toolsCheckedAt: '2026-12-01', toolsSource: 'author' as const, toolsTok: 1234 } : {}) }
  const entry: Entry = { key: 'mcp:zz', source: 'mcp', id: 'zz', itemId: 'zz-connector', kind: 'mcp', name: 'Zz Connector', enabled: true, can: { toggle: false, update: false, remove: false, open: false }, ...(measured ? { measured } : {}) }
  const store = createStore({ ...base, lang, byId: { ...base.byId, [item.id]: item }, scan: { ...base.scan, entries: [...base.scan.entries, entry] } })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return store
}

const overview = async () => within(await screen.findByRole('dialog')).getByRole('tabpanel')

afterEach(cleanup)

describe('connector tools in the window drawer', () => {
  test('before install: the author list, the day it was checked and the estimate marked as one (R6)', async () => {
    const store = await mount()
    store.set({ drawer: { id: 'zz-connector' } })
    const panel = await overview()
    expect(within(panel).getByRole('heading', { name: 'Ferramentas' })).toBeTruthy()
    expect(panel.textContent).toContain('2 ferramentas na lista do autor, conferida em 1 de dezembro de 2026.')
    const list = within(panel).getByRole('list', { name: 'Ferramentas na lista do autor' })
    expect(within(list).getAllByRole('listitem').map((x) => x.querySelector('code')?.textContent)).toEqual(['browser_click', 'browser_close'])
    expect(panel.textContent).toMatch(/~1,2\smil tokens: estimativa só com os nomes e as descrições/)
    expect(within(panel).queryByRole('list', { name: 'Ferramentas medidas no seu computador' })).toBeNull()
  })

  test('English: the English descriptions, the Portuguese one when there is none', async () => {
    const store = await mount({ lang: 'en' })
    store.set({ drawer: { id: 'zz-connector' } })
    const panel = await overview()
    expect(panel.textContent).toContain("2 tools in the author's list, checked on December 1, 2026.")
    expect(panel.textContent).toContain('Clicks an element on the page.')
    expect(panel.textContent).toContain('Fecha o navegador.')
    expect(panel.textContent).toMatch(/an estimate from the names and descriptions only/)
  })

  test('after install, the same tools measured: the measured cost replaces the estimate, no second list (R7)', async () => {
    const measured = { at: '2026-12-03T10:00:00.000Z', tokens: 2500, tools: [{ name: 'browser_close', description: 'Close the page' }, { name: 'browser_click', description: 'Click' }] }
    const store = await mount({ measured })
    store.set({ drawer: { key: 'mcp:zz' } })
    const panel = await overview()
    expect(panel.textContent).toMatch(/2,5\smil tokens, medidos no seu computador em 3 de dezembro de 2026\./)
    expect(panel.textContent).not.toMatch(/estimativa/)
    expect(within(panel).queryByRole('list', { name: 'Ferramentas medidas no seu computador' })).toBeNull()
  })

  test('after install, opened by id from the catalog: the installed entry still gives its measurement (R7)', async () => {
    const measured = { at: '2026-12-03T10:00:00.000Z', tokens: 2500, tools: [{ name: 'browser_click', description: 'Click' }, { name: 'browser_close', description: 'Close' }] }
    const store = await mount({ measured })
    store.set({ drawer: { id: 'zz-connector' } })
    const panel = await overview()
    expect(panel.textContent).toMatch(/2,5\smil tokens, medidos no seu computador em 3 de dezembro de 2026\./)
    expect(panel.textContent).not.toMatch(/estimativa/)
  })

  test('after install, other tools measured: the measured list shows, with the difference said (R7)', async () => {
    const measured = { at: '2026-12-03T10:00:00.000Z', tokens: 900, tools: [{ name: 'browser_click', description: 'Click' }, { name: 'browser_tabs', description: 'Manage tabs' }] }
    const store = await mount({ measured })
    store.set({ drawer: { key: 'mcp:zz' } })
    const panel = await overview()
    expect(panel.textContent).toContain('A versão instalada não traz as mesmas ferramentas da lista do autor.')
    const list = within(panel).getByRole('list', { name: 'Ferramentas medidas no seu computador' })
    expect(list.textContent).toContain('browser_tabs')
    expect(list.textContent).toContain('Manage tabs')
    expect(panel.textContent).toContain('2 ferramentas medidas no seu computador em 3 de dezembro de 2026')
  })

  test('nothing without a list or a measurement; a measurement alone shows its list (R6, R7)', async () => {
    let store = await mount({ withList: false })
    store.set({ drawer: { key: 'mcp:zz' } })
    expect(within(await overview()).queryByRole('heading', { name: 'Ferramentas' })).toBeNull()
    cleanup()
    store = await mount({ withList: false, measured: { at: '2026-12-03T10:00:00.000Z', tokens: 300, tools: [{ name: 'only_tool', description: '' }] } })
    store.set({ drawer: { key: 'mcp:zz' } })
    const panel = await overview()
    expect(within(panel).getByRole('list', { name: 'Ferramentas medidas no seu computador' }).textContent).toContain('only_tool')
    expect(panel.textContent).not.toContain('lista do autor')
  })
})
