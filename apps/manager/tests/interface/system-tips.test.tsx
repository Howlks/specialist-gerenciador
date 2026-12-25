/** @vitest-environment jsdom */
// The system tips in the window (manager/system-tips.md R12 to R17), in demo mode: nothing changes before the confirmation.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Entry, UsageTotals } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import { tipsFor } from '../../src/interface/src/state/system-tips'

async function mount(patch: (api: SaApi) => void = () => undefined, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  patch(api)
  const store = createStore({ ...initialState(await api.boot()), lang })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { api, store }
}
const nav = (name: RegExp) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))
const total: UsageTotals = { days: 30, from: '2026-11-25', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 }

afterEach(cleanup)

describe('Installed and "Dicas"', () => {
  test('Installed shows the first tips and leads to all of them', async () => {
    await mount()
    expect(screen.getByRole('heading', { name: 'Dicas para deixar o Claude Code mais leve' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Ver todas \(\d+\)$/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dicas' })).toBeTruthy()
    expect(screen.getByText(/^Seguindo todas, você libera ~/)).toBeTruthy()
  })

  test('turning off asks first, with the reason; cancel calls nothing', async () => {
    const { api, store } = await mount()
    const toggle = vi.spyOn(api, 'toggle')
    nav(/Dicas/)
    const open = () => fireEvent.click(screen.getByRole('button', { name: /^Desligar: Supabase/ }))
    open()
    let dialog = await screen.findByRole('dialog', { name: /^Desligar Supabase/ })
    expect(dialog.textContent).toContain('Ligado, mas sem nenhum uso no histórico.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(toggle).not.toHaveBeenCalled()
    open()
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desligar' }))
    await waitFor(() => expect(toggle).toHaveBeenCalledWith('mcp:supabase', false))
    // The change resolves the tip (R17).
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Desligar: Supabase/ })).toBeNull(), { timeout: 6000 })
    expect(store.get().scan.entries.find((e) => e.key === 'mcp:supabase')!.enabled).toBe(false)
  }, 15000)

  test('an entry that became busy or off after the tip is skipped', async () => {
    const { api, store } = await mount()
    const toggle = vi.spyOn(api, 'toggle')
    nav(/Dicas/)
    fireEvent.click(screen.getByRole('button', { name: /^Desligar: Supabase/ }))
    store.set({ pending: new Set(['mcp:supabase']) })
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Desligar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(toggle).not.toHaveBeenCalled()
  })

  test('a plugin used in one project only gives the command to copy, and nothing runs', async () => {
    const { api } = await mount()
    const copy = vi.spyOn(api, 'copy').mockResolvedValue(true)
    const toggle = vi.spyOn(api, 'toggle')
    nav(/Dicas/)
    fireEvent.click(screen.getByRole('button', { name: /^Copiar comando: / }))
    await waitFor(() => expect(copy).toHaveBeenCalledWith('claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill --scope project'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(toggle).not.toHaveBeenCalled()
  })

  test('a dismissed tip leaves both screens and comes back with "Mostrar dispensadas"', async () => {
    const { store } = await mount()
    nav(/Dicas/)
    fireEvent.click(screen.getByRole('button', { name: /^Dispensar: Supabase/ }))
    await waitFor(() => expect(store.get().settings.dismissedTips).toEqual(['unused:mcp:supabase']))
    expect(screen.queryByRole('button', { name: /^Desligar: Supabase/ })).toBeNull()
    nav(/Instalados/)
    expect(screen.queryByRole('button', { name: /^Desligar: Supabase/ })).toBeNull()
    nav(/Dicas/)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar dispensadas (1)' }))
    expect(await screen.findByRole('button', { name: /^Desligar: Supabase/ })).toBeTruthy()
  })

  test('in English, and with nothing to say', async () => {
    const { store } = await mount(undefined, 'en')
    store.set((s) => ({ scan: { ...s.scan, entries: [] } }))
    nav(/Tips/)
    expect(await screen.findByText('No tips right now')).toBeTruthy()
  })
})

describe('what goes into the rules', () => {
  const e = (key: string, o: Partial<Entry> = {}): Entry => ({ key, source: 'skill', id: key.split(':').at(-1)!, name: key, itemId: null, kind: 'skill', enabled: true, tokens: 500, can: { toggle: true, update: false, remove: true, open: true }, ...o })
  const usage = { 7: total, 30: total, 90: total }
  const ids = (entries: Entry[], o: Partial<Parameters<typeof tipsFor>[0]> = {}) => tipsFor({ entries, usage, pc: null, byId: {}, ...o }).map((t) => t.id)

  test('another AI\'s item gives no tip; no history read gives no "unused"', () => {
    expect(ids([e('skill:a'), e('cursor:skill:b', { ai: 'cursor' })])).toEqual(['unused:skill:a'])
    expect(ids([e('skill:a')], { usage: null })).toEqual([])
    expect(ids([e('skill:a')], { usage: { ...usage, 30: { ...total, files: 0 } } })).toEqual([])
  })

  test('the uses by folder add up over the keys of a plugin', () => {
    const t90: UsageTotals = { ...total, count: { 'skill:x': 3, 'cmd:y': 2 }, folders: 3, perFolder: { 'skill:x': { shop: 3 }, 'cmd:y': { shop: 2 } } }
    const plugin = e('plugin:p@m', { source: 'plugin', kind: 'plugin', id: 'p@m', scope: 'user', inventory: { skills: ['x'], commands: ['y'], agents: [], mcp: [] } })
    const input = { usage: { 7: total, 30: { ...total, count: { 'skill:x': 1 } }, 90: t90 } }
    expect(tipsFor({ entries: [plugin], pc: null, byId: {}, ...input })[0]).toMatchObject({ id: 'scope:plugin:p@m', reason: { folder: 'shop', uses: 5 } })
    const two = { ...t90, perFolder: { ...t90.perFolder, 'cmd:y': { blog: 2 } } }
    expect(tipsFor({ entries: [plugin], pc: null, byId: {}, usage: { ...input.usage, 90: two } })).toEqual([])
  })
})
