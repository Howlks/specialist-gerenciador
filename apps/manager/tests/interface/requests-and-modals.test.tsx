/** @vitest-environment jsdom */
// Pending request of the agent and window modals (#138): whoever closes the modal dismisses the request, the request that left
// closes the modal in the other windows and the URL request does not hide the pending one.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaEvents } from '../../src/shared/api'
import type { PlanRequest } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { requestFromUrl } from '../../src/interface/src/request-from-url'
import { AppProvider, type AllActions, useActions } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(o: { url?: PlanRequest | null; pendente?: PlanRequest | null } = {}) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  const chamadas: string[] = []
  const listeners: ((r: SaEvents['request']) => void)[] = []
  const on = api.on.bind(api)
  api.on = ((ev: keyof SaEvents, fn: (d: unknown) => void) => {
    if (ev === 'request') listeners.push(fn)
    return on(ev, fn)
  }) as typeof api.on
  api.dismissRequest = async () => (chamadas.push('dismissRequest'), null)
  let actions: AllActions | null = null
  function Capture() {
    actions = useActions()
    return null
  }
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={o.url} pendingRequest={o.pendente} />
      <Capture />
    </AppProvider>,
  )
  /** The agent sends the `request` event (null: the pending request left). */
  const evento = (r: PlanRequest | null) => act(() => listeners.forEach((f) => f(r)))
  return { api, store, boot, chamadas, evento, acoes: actions! as AllActions }
}

afterEach(cleanup)

describe('pending request and modals', () => {
  test('cancelling the bulk confirmation of the pending request discards it in the agent', async () => {
    const { store, chamadas } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(store.get().modal).toBeNull())
    expect(chamadas).toEqual(['dismissRequest'])
  })

  test('cancelling the roll back version and the app-source plan of the pending request discards it', async () => {
    const { store, boot, chamadas, evento } = await mount()
    const key = Object.keys(boot.state.previous || {})[0]!
    evento({ ids: [key], from: 'link', action: 'rollback' })
    expect(store.get().modal).toMatchObject({ type: 'rollback', request: true })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
    expect(chamadas).toEqual(['dismissRequest'])

    // The terminal and the MCP connector request with source app.
    evento({ ids: ['ollama'], from: 'app' })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', request: true, plan: expect.anything() }))
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
    expect(chamadas).toEqual(['dismissRequest', 'dismissRequest'])
  })

  test('cancelling the plan that came from the URL does not touch the agent\'s pending request', async () => {
    const { store, chamadas } = await mount({ url: { ids: ['ollama'], from: 'site' } })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan' }))
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    await waitFor(() => expect(store.get().modal).toBeNull())
    expect(chamadas).toEqual([])
  })

  test('the pending request left (another window confirmed): its modal closes here; a modal of this window stays', async () => {
    const { store, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento(null)
    expect(store.get().modal).toBeNull()

    act(() => store.set({ modal: { type: 'bulk', action: 'remove', ids: ['superpowers'], from: 'site' } }))
    evento(null)
    expect(store.get().modal).toMatchObject({ type: 'bulk' })
  })

  test('a new request with a plan under review: the plan stays, the request waits and opens when the plan closes', async () => {
    const { store, chamadas, evento, acoes } = await mount()
    await act(async () => void (await acoes.openPlan(['ollama'], 'app')))
    const plan = store.get().modal
    expect(plan).toMatchObject({ type: 'plan', plan: expect.anything() })

    evento({ ids: ['superpowers'], from: 'link', action: 'remove' })
    expect(store.get().modal).toBe(plan)
    expect(store.get().nextRequest).toMatchObject({ ids: ['superpowers'] })
    expect(await screen.findByText(/Chegou outro pedido/)).toBeTruthy()

    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', request: true })
    expect(store.get().nextRequest).toBeNull()
    expect(chamadas).toEqual([])
  })

  test('a new request over the modal of the previous request: closing the previous one does not discard the new one in the agent', async () => {
    const { store, chamadas, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'disable' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', request: false })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(chamadas).toEqual([])
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', request: true })
  })

  test('the request that was waiting leaves the agent (another window confirmed): does not open later', async () => {
    const { store, evento } = await mount({ url: { ids: ['superpowers'], from: 'site', action: 'remove' }, pendente: { ids: ['playwright-mcp'], from: 'link', action: 'disable' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    expect(store.get().nextRequest).toMatchObject({ action: 'disable' })
    evento(null)
    expect(store.get().nextRequest).toBeNull()
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
  })

  test('the bulk confirmation says where the request came from', async () => {
    const { evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    expect(within(dialog).getByText(/Pedido vindo de um link/)).toBeTruthy()
    expect(within(dialog).queryByText(/Pedido vindo do site/)).toBeNull()
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    evento({ ids: ['playwright-mcp'], from: 'app', action: 'disable' })
    expect(within(await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })).getByText(/Pedido vindo do terminal ou do conector/)).toBeTruthy()
  })

  test('open from the terminal (?from=terminal) becomes an app-source request, and the plan does not say it came from the site', async () => {
    const api = createDemoApi()
    history.replaceState(null, '', '/?install=ollama,kokoro')
    expect(await requestFromUrl(api)).toEqual({ ids: ['ollama', 'kokoro'], from: 'site' })
    expect(location.search).toBe('')
    history.replaceState(null, '', '/?install=ollama&from=terminal')
    const request = await requestFromUrl(api)
    expect(request).toEqual({ ids: ['ollama'], from: 'app' })
    const { store } = await mount({ url: request })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', plan: expect.anything() }))
    expect(screen.queryByText(/Pedido vindo do site/)).toBeNull()
  })

  test('?rollback= takes a key with a space or an accent, as the terminal sends it, and drops one with a control character (cli-rollback R14)', async () => {
    const api = createDemoApi()
    const key = 'skill:Minha Skill de ação'
    history.replaceState(null, '', '/?rollback=' + encodeURIComponent(key))
    expect(await requestFromUrl(api)).toEqual({ ids: [key], from: 'link', action: 'rollback' })
    for (const bad of ['skill:a' + String.fromCharCode(27) + '[31m', 'skill:a' + String.fromCharCode(10) + 'b', 'x'.repeat(201)]) {
      history.replaceState(null, '', '/?rollback=' + encodeURIComponent(bad))
      expect(await requestFromUrl(api), JSON.stringify(bad)).toBeNull()
    }
  })

  test('every request also reads under its 3.2.0 parameter names, which the site and the terminal still write (english-names R11)', async () => {
    const api = createDemoApi()
    const cases: [string, PlanRequest | null][] = [
      ['/?instalar=ollama,kokoro', { ids: ['ollama', 'kokoro'], from: 'site' }],
      ['/?instalar=ollama&de=terminal', { ids: ['ollama'], from: 'app' }],
      ['/?remover=ollama', { ids: ['ollama'], from: 'site', action: 'remove' }],
      ['/?desligar=context7', { ids: ['context7'], from: 'site', action: 'disable' }],
      ['/?voltar=' + encodeURIComponent('skill:x y'), { ids: ['skill:x y'], from: 'link', action: 'rollback' }],
      ['/?install=n8n&instalar=ollama', { ids: ['n8n'], from: 'site' }],
      // The demo decodes no code: the window keeps it as it came, to warn that it found nothing.
      ['/?codigo=SA-abc', { ids: ['SA-abc'], from: 'site' }],
    ]
    for (const [url, request] of cases) {
      history.replaceState(null, '', url)
      expect(await requestFromUrl(api), url).toEqual(request)
      expect(location.search).toBe('')
    }
  })

  test('bulk confirmation and roll back version with nothing known warn, and the pending request leaves the agent', async () => {
    const { store, chamadas, evento } = await mount()
    evento({ ids: ['nao-existe'], from: 'link', action: 'remove' })
    expect(store.get().modal).toBeNull()
    expect(await screen.findByText(/Não achei no catálogo: nao-existe/)).toBeTruthy()
    expect(chamadas).toEqual(['dismissRequest'])

    evento({ ids: ['superpowers', 'tambem-nao'], from: 'link', action: 'remove' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', ids: ['superpowers'] })
    expect(await screen.findByText(/Não achei no catálogo: tambem-nao/)).toBeTruthy()
    expect(chamadas).toEqual(['dismissRequest'])
    act(() => store.set({ modal: null }))

    evento({ ids: ['plugin:sem-versao@x'], from: 'link', action: 'rollback' })
    expect(store.get().modal).toBeNull()
    expect(await screen.findByText(/Sem versão anterior guardada/)).toBeTruthy()
    expect(chamadas).toEqual(['dismissRequest', 'dismissRequest'])
  })

  test('a pending request plan that fails warns and discards the request; the plan of a click in the window does not discard', async () => {
    const { api, store, chamadas, evento, acoes } = await mount()
    api.plan = async () => {
      throw new Error('agente caiu')
    }
    evento({ ids: ['ollama'], from: 'app' })
    await waitFor(() => expect(chamadas).toEqual(['dismissRequest']))
    expect(store.get().modal).toBeNull()
    expect(await screen.findByText('Não consegui montar o plano.')).toBeTruthy()

    await act(async () => void (await acoes.openPlan(['ollama'], 'app')))
    expect(store.get().modal).toBeNull()
    expect(chamadas).toEqual(['dismissRequest'])
  })

  test('the plan that arrives after the person closed does not reopen or replace another modal; the error does not close someone else\'s modal', async () => {
    const { api, store, acoes } = await mount()
    const plan = api.plan.bind(api)
    let release: (fail: boolean) => void = () => undefined
    api.plan = (ids) =>
      new Promise((ok, failure) => {
        release = (fail) => (fail ? failure(new Error('x')) : ok(plan(ids)))
      })

    // Esc while the plan is loading: the response does not reopen the plan.
    let ready = acoes.openPlan(['ollama'], 'app')
    expect(store.get().modal).toMatchObject({ type: 'plan', plan: null })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    await act(async () => (release(false), await ready))
    expect(store.get().modal).toBeNull()

    // A click outside the box while the plan is loading closes it too, with the same effect (install-plan R3).
    ready = acoes.openPlan(['ollama'], 'app')
    const backdrop = (await screen.findByRole('dialog')).parentElement!
    act(() => fireEvent.click(backdrop))
    expect(store.get().modal).toBeNull()
    await act(async () => (release(false), await ready))
    expect(store.get().modal).toBeNull()

    // Another modal came in while the plan was loading: the response does not replace it.
    ready = acoes.openPlan(['ollama'], 'app')
    const other = { type: 'remove' as const, key: 'plugin:superpowers@claude-plugins-official' }
    act(() => store.set({ modal: other }))
    await act(async () => (release(false), await ready))
    expect(store.get().modal).toBe(other)

    // And the plan error does not close someone else's modal.
    act(() => store.set({ modal: null }))
    ready = acoes.openPlan(['ollama'], 'app')
    act(() => store.set({ modal: other }))
    await act(async () => (release(true), await ready))
    expect(store.get().modal).toBe(other)
  })

  test('a request for several items waiting for a plan of this window opens afterwards only with what did not become a job', async () => {
    const { store, evento, acoes } = await mount()
    await act(async () => void (await acoes.openPlan(['ollama'], 'app')))
    evento({ ids: ['ollama', 'kokoro'], from: 'app' })
    expect(store.get().nextRequest).toMatchObject({ ids: ['ollama', 'kokoro'] })

    // The user confirms their plan: the waiting one opens without ollama, which already became a job.
    await act(async () => void (await acoes.confirmPlan()))
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', ids: ['kokoro'], request: true }))
    // The agent sends the rest (only kokoro): it is the same request, the modal stays and there is no other warning.
    const plan = store.get().modal
    evento({ ids: ['kokoro'], from: 'app' })
    expect(store.get().modal).toBe(plan)
    expect(store.get().nextRequest).toBeNull()
  })

  test('the same request again with its modal open: the modal stays the pending one\'s and null closes it', async () => {
    const request: PlanRequest = { ids: ['superpowers'], from: 'link', action: 'remove' }
    const { store, evento } = await mount({ pendente: request })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ...request })
    expect(store.get().modal).toMatchObject({ type: 'bulk', request: true })
    expect(store.get().nextRequest).toBeNull()
    expect(screen.queryByText(/Chegou outro pedido/)).toBeNull()
    evento(null)
    expect(store.get().modal).toBeNull()
  })

  test('the modal of a replaced request closes when another window creates the job it handles', async () => {
    const { api, store, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'disable' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', request: false })

    // Another window confirmed the previous request: the remove job reaches every window.
    const key = store.get().scan.entries.find((e) => e.itemId === 'superpowers')!.key
    await act(async () => void (await api.remove(key)))
    // The previous request's modal closes (confirming again would create another job) and the waiting one opens.
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', ids: ['playwright-mcp'], request: true })
  })

  test('another window handles part of the request open here: the rest waits without a warning and the modal closes with the job', async () => {
    const { api, store, evento } = await mount({ pendente: { ids: ['superpowers', 'playwright-mcp'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 2 itens\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'remove' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', request: false })
    expect(store.get().nextRequest).toMatchObject({ ids: ['playwright-mcp'] })
    expect(screen.queryByText(/Chegou outro pedido/)).toBeNull()

    const key = store.get().scan.entries.find((e) => e.itemId === 'superpowers')!.key
    await act(async () => void (await api.remove(key)))
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', ids: ['playwright-mcp'], request: true })
  })

  test('confirming the batch of the pending request discards it in the agent before the jobs', async () => {
    const { api, store, chamadas } = await mount({ pendente: { ids: ['superpowers', 'nao-instalado'], from: 'link', action: 'remove' } })
    const remove = api.remove.bind(api)
    api.remove = async (key) => (chamadas.push('remove'), remove(key))
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover 1 item' }))
    await waitFor(() => expect(chamadas).toEqual(['dismissRequest', 'remove']))
    expect(store.get().modal).toBeNull()
  })

  test('a URL request that opens nothing does not hide the agent\'s pending one', async () => {
    const { store } = await mount({ url: { ids: ['nao-existe'], from: 'site', action: 'remove' }, pendente: { ids: ['playwright-mcp'], from: 'link', action: 'disable' } })
    await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', request: true })
  })
})
