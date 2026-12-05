/** @vitest-environment jsdom */
// In the window: roll back with confirmation, skip the new version and what's new in the drawer and in the Queue.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount() {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { store }
}

afterEach(cleanup)

describe('versions', () => {
  test('roll back version: confirms with the version, the date and the plan code, and goes to the Fila', async () => {
    const { store } = await mount()
    store.set({ drawer: { key: 'skill:roblox-game' } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voltar versão' }))
    const modal = await screen.findByRole('dialog', { name: /para a versão anterior/ })
    expect(within(modal).getByText(/Volta para 4d1e0b7/)).toBeTruthy()
    expect(within(modal).getByText(/Código do plano: SA-/)).toBeTruthy()
    expect(store.get().jobs).toHaveLength(0)
    fireEvent.click(within(modal).getByRole('button', { name: 'Voltar versão' }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    await waitFor(() => expect(store.get().jobs[0]?.kind).toBe('rollback'))
  })

  test('skipping the new version hides the warning until another version; notifying again undoes it', async () => {
    const { store } = await mount()
    const key = 'plugin:superpowers@claude-plugins-official'
    store.set({ drawer: { key } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Ignorar a versão 6.4.2' }))
    await waitFor(() => expect(store.get().scan.statuses[key]).toMatchObject({ status: 'atualizado', ignored: '6.4.2' }))
    expect(await within(drawer).findByText('6.4.2 ignorada')).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voltar a avisar' }))
    await waitFor(() => expect(store.get().scan.statuses[key]?.status).toBe('atualizar'))
  })

  test('what\'s new: loads only when the person opens it, in the drawer and in the Fila', async () => {
    const { store } = await mount()
    const key = 'plugin:superpowers@claude-plugins-official'
    store.set({ drawer: { key } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    expect(within(drawer).queryByText(/Brainstorm mais rápido/)).toBeNull()
    const det = within(drawer).getByText('Novidades da versão').closest('details')!
    det.open = true
    fireEvent(det, new Event('toggle'))
    expect(await within(drawer).findByText(/Brainstorm mais rápido/)).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('button', { name: /Atualizar/ }))
    await waitFor(() => expect(store.get().jobs[0]?.kind).toBe('update'))
    store.set({ view: 'activity', drawer: null })
    expect((await screen.findAllByText('Novidades da versão')).length).toBeGreaterThan(0)
  })
})
