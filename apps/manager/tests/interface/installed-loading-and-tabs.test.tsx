/** @vitest-environment jsdom */
// Installed (installed-screen.md R4, R24 to R30): the loading panels of the first read and the first check, the strip of a check
// with the list on screen, the reduced motion exception, and the two tabs with their counts, columns, chips, keyboard and search.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { translator } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState, type Store, type UiState } from '../../src/interface/src/state/store'
import { createActions } from '../../src/interface/src/state/actions'
import { tabOf } from '../../src/interface/src/state/derived'
import css from '../../src/interface/src/styles/global.css?raw'

async function mount(over: (s: UiState) => Partial<UiState> = () => ({})) {
  const api = createDemoApi()
  const initial = { ...initialState(await api.boot()), lang: 'pt' as const }
  const store = createStore({ ...initial, ...over(initial) })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { api, store }
}

// The tabs follow tabOf (Cursor and Codex entries sit in the first tab without a switch: manager-across-ais.md R9).
const switchable = (s: Store) => s.get().scan.entries.filter((e) => tabOf(e) === 'switchable')
const others = (s: Store) => s.get().scan.entries.filter((e) => tabOf(e) === 'other')
const withSwitch = (s: Store) => s.get().scan.entries.filter((e) => e.can.toggle)
const tab = (name: RegExp) => screen.getByRole('tab', { name })
const firstTab = () => tab(/^Plugins, skills e conectores/)
const secondTab = () => tab(/^Programas e pastas/)
const table = () => screen.getByRole('table')
const rowNames = () => within(table()).queryAllByRole('row').slice(1).map((r) => r.textContent || '')

afterEach(cleanup)

describe('loading panels (R4, R24, R25)', () => {
  test('first read: the warnings stay above and the panel says what is read, with the cube and a bar with no known end', async () => {
    await mount((s) => ({ scan: { ...s.scan, entries: [], statuses: {}, scannedAt: null, claudeCli: false } }))
    const panel = screen.getByRole('status', { name: 'Lendo o que está instalado neste computador' })
    expect(within(panel).getByRole('heading', { name: 'Lendo o que está instalado neste computador' })).toBeTruthy()
    expect(within(panel).getByText(/Plugins e skills do Claude Code, conectores, mods e programas/)).toBeTruthy()
    const bar = within(panel).getByRole('progressbar', { name: 'Lendo o que está instalado neste computador' })
    expect(bar.getAttribute('aria-valuenow')).toBeNull()
    // The cube and the stripe of the bar keep pulsing with reduced motion (R26).
    expect(panel.querySelectorAll('[data-pulse]').length).toBe(2)
    const warning = screen.getByText(/Não achei o Claude Code neste computador/)
    expect(warning.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  test('first check: panel with the progress, and "Ver a lista agora" shows the list with the strip until the check ends', async () => {
    const { store } = await mount((s) => ({ scan: { ...s.scan, statuses: {}, checking: true }, progress: { check: { kind: 'check', done: 12, total: 40 } } }))
    const panel = screen.getByRole('status', { name: 'Procurando atualizações' })
    const bar = within(panel).getByRole('progressbar')
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax'), bar.getAttribute('aria-valuetext')]).toEqual(['12', '40', '12 de 40'])
    expect(within(panel).getByText('12 de 40')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()

    fireEvent.click(within(panel).getByRole('button', { name: 'Ver a lista agora' }))
    expect(screen.getByRole('table')).toBeTruthy()
    const strip = screen.getByRole('status', { name: 'Procurando atualizações' })
    expect(strip.textContent).toContain('12 de 40')
    expect(within(strip).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('12')
    // The list stays usable: the switches are there.
    expect(screen.getAllByRole('switch').length).toBe(withSwitch(store).length)

    // The check ends: no strip, and the next first check shows the panel again.
    const actions = createActions(store, createDemoApi())
    act(() => actions.applyScan({ ...store.get().scan, checking: false }))
    expect(screen.queryByRole('status', { name: 'Procurando atualizações' })).toBeNull()
    expect(store.get().checkPanelHidden).toBe(false)
    act(() => actions.applyScan({ ...store.get().scan, statuses: {}, checking: true }))
    expect(screen.getByRole('button', { name: 'Ver a lista agora' })).toBeTruthy()
  })

  test('first check before the first count: the bar runs with no known end and there is no count', async () => {
    await mount((s) => ({ scan: { ...s.scan, statuses: {}, checking: true } }))
    const panel = screen.getByRole('status', { name: 'Procurando atualizações' })
    expect(within(panel).getByRole('progressbar').getAttribute('aria-valuenow')).toBeNull()
    expect(within(panel).queryByText(/ de \d/)).toBeNull()
  })

  test('a check with the statuses known keeps the list and shows only the strip', async () => {
    const { store } = await mount((s) => ({ scan: { ...s.scan, checking: true }, progress: { check: { kind: 'check', done: 3, total: 16 } } }))
    expect(screen.queryByRole('button', { name: 'Ver a lista agora' })).toBeNull()
    const strip = screen.getByRole('status', { name: 'Procurando atualizações' })
    expect(strip.textContent).toContain('3 de 16')
    expect(within(table()).getAllByRole('row').length).toBe(switchable(store).length + 1)
  })
})

describe('reduced motion (R26)', () => {
  test('only the elements marked data-pulse escape the global rule, and they pulse without moving', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).toMatch(/\*:not\(\[data-pulse\]\), \*::before, \*::after \{ animation: none !important; transition: none !important \}/)
    expect(block).toMatch(/\[data-pulse\] \{ animation: sa-pulse [^}]*!important/)
    const pulse = css.match(/@keyframes sa-pulse \{([^\n]*)\}/)?.[1] || ''
    expect(pulse).toContain('opacity')
    expect(pulse).not.toContain('transform')
  })

  test('the spinner of a row being checked carries the mark', async () => {
    await mount((s) => ({ scan: { ...s.scan, statuses: {}, checking: true }, checkPanelHidden: true }))
    const pill = within(table()).getAllByText('Verificando')[0]!
    expect(pill.parentElement?.querySelector('[data-pulse]')).toBeTruthy()
  })
})

describe('tabs (R27 to R30)', () => {
  test('two tabs with their counts; the first one with a switch and uses, the second without, and with the note', async () => {
    const { store } = await mount()
    expect(screen.getByRole('tablist', { name: 'O que está instalado' })).toBeTruthy()
    expect(firstTab().textContent).toBe('Plugins, skills e conectores' + switchable(store).length)
    expect(secondTab().textContent).toBe('Programas e pastas' + others(store).length)
    expect(firstTab().getAttribute('aria-selected')).toBe('true')
    const panel = screen.getByRole('tabpanel')
    expect(panel.getAttribute('aria-labelledby')).toBe(firstTab().id)
    expect(firstTab().getAttribute('aria-controls')).toBe(panel.id)
    expect(within(table()).getAllByRole('switch').length).toBe(withSwitch(store).length)
    expect(within(table()).getByRole('columnheader', { name: 'Usos 30d' })).toBeTruthy()
    expect(rowNames().some((r) => r.includes('Ollama'))).toBe(false)
    expect(screen.queryByText(/não se ligam e desligam por aqui/)).toBeNull()

    fireEvent.click(secondTab())
    expect(secondTab().getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(secondTab().id)
    expect(rowNames().length).toBe(others(store).length)
    expect(rowNames().some((r) => r.includes('Ollama'))).toBe(true)
    expect(within(table()).queryAllByRole('switch')).toEqual([])
    expect(within(table()).queryByRole('columnheader', { name: 'Usos 30d' })).toBeNull()
    // Each row has only name, type, version, status and actions.
    for (const r of within(table()).getAllByRole('row')) expect(r.children.length).toBe(5)
    expect(screen.getByText(/Programas, pastas e itens marcados por você não se ligam e desligam por aqui\. Para tirar um deles, abra o item e use Remover\./)).toBeTruthy()
    // The top counts stay global (R1).
    expect(screen.getByText(new RegExp(`^${store.get().scan.entries.length} itens`))).toBeTruthy()
  })

  test('arrows, Home and End move between the tabs and only the open one is in the Tab order', async () => {
    await mount()
    // The demo also has hooks and permission rules: a third tab (hooks-and-permissions.md R11).
    const hooksTab = () => tab(/^Hooks e permissões/)
    await screen.findByRole('tab', { name: /^Hooks e permissões/ })
    firstTab().focus()
    fireEvent.keyDown(firstTab(), { key: 'ArrowRight' })
    expect(secondTab().getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(secondTab())
    expect([firstTab().tabIndex, secondTab().tabIndex, hooksTab().tabIndex]).toEqual([-1, 0, -1])
    fireEvent.keyDown(secondTab(), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(hooksTab())
    fireEvent.keyDown(hooksTab(), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(firstTab())
    fireEvent.keyDown(firstTab(), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(hooksTab())
    fireEvent.keyDown(hooksTab(), { key: 'Home' })
    expect(firstTab().getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(firstTab(), { key: 'End' })
    expect(hooksTab().getAttribute('aria-selected')).toBe('true')
  })

  test('type and status chips count only the open tab; changing tab keeps the search and sets the chips back to all', async () => {
    const { store } = await mount()
    const chip = (name: RegExp) => screen.queryByRole('button', { name })
    const up = (list: Entry[]) => list.filter((e) => store.get().scan.statuses[e.key]?.status === 'atualizar').length
    expect(chip(/^Com atualização/)?.textContent).toBe('Com atualização' + up(switchable(store)))
    expect(chip(/^Programas\s?\d/)).toBeNull()
    expect(chip(/^Plugins\s?\d/)).toBeTruthy()

    fireEvent.click(chip(/^Com atualização/)!)
    // Home on the tab already open changes nothing.
    fireEvent.keyDown(firstTab(), { key: 'Home' })
    expect(store.get().filters.installed.status).toBe('up')
    fireEvent.change(screen.getByPlaceholderText('Buscar no que está instalado'), { target: { value: 'o' } })
    fireEvent.click(secondTab())
    expect(store.get().filters.installed).toMatchObject({ tab: 'other', status: 'all', type: 'all', q: 'o' })
    expect(chip(/^Com atualização/)?.textContent).toBe('Com atualização' + up(others(store)))
    expect(chip(/^Programas\s?\d/)).toBeTruthy()
    expect(chip(/^Plugins\s?\d/)).toBeNull()
  })

  test('a search with nothing in the open tab points to the other tab and opens it', async () => {
    await mount()
    fireEvent.change(screen.getByPlaceholderText('Buscar no que está instalado'), { target: { value: 'ollama' } })
    expect(screen.getByText('Nada nesta aba. 1 resultado em Programas e pastas.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver em Programas e pastas' }))
    expect(secondTab().getAttribute('aria-selected')).toBe('true')
    expect(rowNames()).toHaveLength(1)
    expect(rowNames()[0]).toContain('Ollama')

    fireEvent.change(screen.getByPlaceholderText('Buscar no que está instalado'), { target: { value: 'nada-assim' } })
    expect(screen.getByText('Nada com esses filtros.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Ver em/ })).toBeNull()
  })

  test('the new texts are in English too', () => {
    const { t } = translator('en')
    expect([t('inst.scanning'), t('inst.checking'), t('inst.showList'), t('check.count', 12, 40)]).toEqual(['Reading what is installed on this computer', 'Looking for updates', 'Show the list now', '12 of 40'])
    expect([t('tab.switchable'), t('tab.other'), t('f.otherTab', 2, 'Programs and folders')]).toEqual(['Plugins, skills and connectors', 'Programs and folders', 'Nothing in this tab. 2 matches in Programs and folders.'])
    expect(t('tab.otherNote', t('a.remove'))).toContain('open it and use Remove.')
  })

  test('with only one group there is no tab bar; a list of programs only keeps the note and the lean table', async () => {
    const { store } = await mount((s) => ({ scan: { ...s.scan, entries: s.scan.entries.filter((e) => tabOf(e) === 'switchable') } }))
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    expect(within(table()).getAllByRole('switch').length).toBe(withSwitch(store).length)
    cleanup()

    const m = await mount((s) => ({ scan: { ...s.scan, entries: s.scan.entries.filter((e) => tabOf(e) === 'other') }, filters: { ...s.filters, installed: { ...s.filters.installed, tab: 'switchable' } } }))
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(rowNames().length).toBe(others(m.store).length)
    expect(within(table()).queryByRole('columnheader', { name: 'Usos 30d' })).toBeNull()
    expect(screen.getByText(/não se ligam e desligam por aqui/)).toBeTruthy()
  })
})
