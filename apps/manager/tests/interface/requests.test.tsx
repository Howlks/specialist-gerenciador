/** @vitest-environment jsdom */
// Requests from the site (specialist-agent:// links): remove and disable only after confirming in the window.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { PlanRequest } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { entriesForRequest } from '../../src/interface/src/state/request-actions'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(request: PlanRequest) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  const calls: string[] = []
  const remove = api.remove.bind(api)
  const toggle = api.toggle.bind(api)
  api.remove = (key) => (calls.push('remove:' + key), remove(key))
  api.toggle = (key, on) => (calls.push(`toggle:${key}:${on}`), toggle(key, on))
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={request} />
    </AppProvider>,
  )
  return { store, calls, boot }
}

afterEach(cleanup)

describe('remove and disable requests', () => {
  test('only the installed items that accept the action get in', async () => {
    const boot = await createDemoApi().boot()
    const e = boot.state.entries
    expect(entriesForRequest(e, ['superpowers', 'ollama'], 'remove').map((x) => x.key)).toEqual(['plugin:superpowers@claude-plugins-official'])
    expect(entriesForRequest(e, ['playwright-mcp'], 'disable').map((x) => x.key)).toEqual(['mcp:playwright'])
    expect(entriesForRequest(e, ['nao-existe'], 'remove')).toEqual([])
  })

  test('remove: shows the confirmation, nothing runs before the click, and the job goes to the Fila', async () => {
    const { store, calls } = await mount({ ids: ['superpowers'], from: 'site', action: 'remove' })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    expect(within(dialog).getByText(/Pedido vindo do site/)).toBeTruthy()
    expect(calls).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover 1 item' }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    expect(calls).toEqual(['remove:plugin:superpowers@claude-plugins-official'])
  })

  test('disable: cancel does not call the agent', async () => {
    const { store, calls } = await mount({ ids: ['playwright-mcp'], from: 'site', action: 'disable' })
    const dialog = await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(store.get().modal).toBeNull())
    expect(calls).toEqual([])
  })

  test('nothing installed: warns and leaves the button disabled', async () => {
    await mount({ ids: ['n8n'], from: 'site', action: 'remove' })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Nada disso está instalado/)).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: /Remover 0 itens/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('the source of a request from the window address goes with the confirming call (log.md R11)', () => {
  async function mountWithSources(request: PlanRequest | null, pending: PlanRequest | null = null) {
    const api = createDemoApi()
    const boot = await api.boot()
    const store = createStore({ ...initialState(boot), lang: 'pt' })
    const sent: unknown[][] = []
    const install = api.install.bind(api)
    const remove = api.remove.bind(api)
    const toggle = api.toggle.bind(api)
    api.install = (ids, read, fingerprint, from) => (sent.push(['install', from]), install(ids, read, fingerprint))
    api.remove = (key, from) => (sent.push(['remove', from]), remove(key))
    api.toggle = (key, on, from) => (sent.push(['toggle', from]), toggle(key, on))
    api.dismissRequest = async () => null
    render(
      <AppProvider store={store} api={api}>
        <App initialRequest={request} pendingRequest={pending} />
      </AppProvider>,
    )
    return { store, sent }
  }

  test('a remove link from the site sends site; a disable link too', async () => {
    const { store, sent } = await mountWithSources({ ids: ['superpowers'], from: 'site', action: 'remove' })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover 1 item' }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    expect(sent).toEqual([['remove', 'site']])
    cleanup()
    const off = await mountWithSources({ ids: ['playwright-mcp'], from: 'site', action: 'disable' })
    const d2 = await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })
    fireEvent.click(within(d2).getByRole('button', { name: /^Desligar 1/ }))
    await waitFor(() => expect(off.sent).toEqual([['toggle', 'site']]))
  })

  test('the terminal open (from=terminal) sends terminal with the install', async () => {
    const { store, sent } = await mountWithSources({ ids: ['context7'], from: 'app' })
    const plan = await screen.findByRole('dialog', { name: /Instalar 1 item/ })
    expect(store.get().modal).toMatchObject({ type: 'plan', source: 'terminal' })
    fireEvent.click(within(plan).getByRole('button', { name: /^Instalar 1/ }))
    await waitFor(() => expect(sent).toEqual([['install', 'terminal']]))
  })

  test('the pending request of the agent sends no source: the agent already knows it', async () => {
    const { sent } = await mountWithSources(null, { ids: ['superpowers'], from: 'link', action: 'remove' })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover 1 item' }))
    await waitFor(() => expect(sent).toEqual([['remove', undefined]]))
  })
})