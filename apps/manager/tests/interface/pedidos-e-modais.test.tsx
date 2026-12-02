/** @vitest-environment jsdom */
// Pending request of the agent and window modals (#138): whoever closes the modal dismisses the request, the request that left
// closes the modal in the other windows and the URL request does not hide the pending one.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaEvents } from '../../src/shared/api'
import type { PlanRequest } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { pedidoDaUrl } from '../../src/interface/src/pedido-da-url'
import { AppProvider, type AllActions, useActions } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(o: { url?: PlanRequest | null; pendente?: PlanRequest | null } = {}) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  const chamadas: string[] = []
  const ouvintes: ((r: SaEvents['request']) => void)[] = []
  const on = api.on.bind(api)
  api.on = ((ev: keyof SaEvents, fn: (d: unknown) => void) => {
    if (ev === 'request') ouvintes.push(fn)
    return on(ev, fn)
  }) as typeof api.on
  api.dismissRequest = async () => (chamadas.push('dismissRequest'), null)
  let acoes: AllActions | null = null
  function Captura() {
    acoes = useActions()
    return null
  }
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={o.url} pendingRequest={o.pendente} />
      <Captura />
    </AppProvider>,
  )
  /** The agent sends the `request` event (null: the pending request left). */
  const evento = (r: PlanRequest | null) => act(() => ouvintes.forEach((f) => f(r)))
  return { api, store, boot, chamadas, evento, acoes: acoes! as AllActions }
}

afterEach(cleanup)

describe('pedido pendente e modais', () => {
  test('cancelar a confirmação em lote do pedido pendente o descarta no agente', async () => {
    const { store, chamadas } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(store.get().modal).toBeNull())
    expect(chamadas).toEqual(['dismissRequest'])
  })

  test('cancelar o voltar versão e o plano de origem app do pedido pendente o descarta', async () => {
    const { store, boot, chamadas, evento } = await mount()
    const chave = Object.keys(boot.state.previous || {})[0]!
    evento({ ids: [chave], from: 'link', action: 'rollback' })
    expect(store.get().modal).toMatchObject({ type: 'rollback', pedido: true })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
    expect(chamadas).toEqual(['dismissRequest'])

    // The terminal and the MCP connector request with source app.
    evento({ ids: ['ollama'], from: 'app' })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', pedido: true, plan: expect.anything() }))
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
    expect(chamadas).toEqual(['dismissRequest', 'dismissRequest'])
  })

  test('cancelar o plano que veio da URL não mexe no pedido pendente do agente', async () => {
    const { store, chamadas } = await mount({ url: { ids: ['ollama'], from: 'site' } })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan' }))
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    await waitFor(() => expect(store.get().modal).toBeNull())
    expect(chamadas).toEqual([])
  })

  test('o pedido pendente saiu (outra janela confirmou): o modal dele fecha aqui; um modal da própria janela fica', async () => {
    const { store, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento(null)
    expect(store.get().modal).toBeNull()

    act(() => store.set({ modal: { type: 'bulk', action: 'remove', ids: ['superpowers'], from: 'site' } }))
    evento(null)
    expect(store.get().modal).toMatchObject({ type: 'bulk' })
  })

  test('pedido novo com um plano em revisão: o plano fica, o pedido espera e abre quando o plano fecha', async () => {
    const { store, chamadas, evento, acoes } = await mount()
    await act(async () => void (await acoes.openPlan(['ollama'], 'app')))
    const plano = store.get().modal
    expect(plano).toMatchObject({ type: 'plan', plan: expect.anything() })

    evento({ ids: ['superpowers'], from: 'link', action: 'remove' })
    expect(store.get().modal).toBe(plano)
    expect(store.get().nextRequest).toMatchObject({ ids: ['superpowers'] })
    expect(await screen.findByText(/Chegou outro pedido/)).toBeTruthy()

    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', pedido: true })
    expect(store.get().nextRequest).toBeNull()
    expect(chamadas).toEqual([])
  })

  test('pedido novo sobre o modal do pedido anterior: fechar o anterior não descarta o novo no agente', async () => {
    const { store, chamadas, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'disable' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', pedido: false })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(chamadas).toEqual([])
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', pedido: true })
  })

  test('o pedido que esperava sai do agente (outra janela confirmou): não abre depois', async () => {
    const { store, evento } = await mount({ url: { ids: ['superpowers'], from: 'site', action: 'remove' }, pendente: { ids: ['playwright-mcp'], from: 'link', action: 'disable' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    expect(store.get().nextRequest).toMatchObject({ action: 'disable' })
    evento(null)
    expect(store.get().nextRequest).toBeNull()
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    expect(store.get().modal).toBeNull()
  })

  test('a confirmação em lote diz de onde veio o pedido', async () => {
    const { evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    expect(within(dialog).getByText(/Pedido vindo de um link/)).toBeTruthy()
    expect(within(dialog).queryByText(/Pedido vindo do site/)).toBeNull()
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    evento({ ids: ['playwright-mcp'], from: 'app', action: 'disable' })
    expect(within(await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })).getByText(/Pedido vindo do terminal ou do conector/)).toBeTruthy()
  })

  test('o abrir do terminal (?de=terminal) vira pedido de origem app, e o plano não diz que veio do site', async () => {
    const api = createDemoApi()
    history.replaceState(null, '', '/?instalar=ollama,kokoro')
    expect(await pedidoDaUrl(api)).toEqual({ ids: ['ollama', 'kokoro'], from: 'site' })
    expect(location.search).toBe('')
    history.replaceState(null, '', '/?instalar=ollama&de=terminal')
    const pedido = await pedidoDaUrl(api)
    expect(pedido).toEqual({ ids: ['ollama'], from: 'app' })
    const { store } = await mount({ url: pedido })
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', plan: expect.anything() }))
    expect(screen.queryByText(/Pedido vindo do site/)).toBeNull()
  })

  test('confirmação em lote e voltar versão sem nada conhecido avisam, e o pedido pendente sai do agente', async () => {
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

  test('plano do pedido pendente que falha avisa e descarta o pedido; o plano de um clique na janela não descarta', async () => {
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

  test('o plano que chega depois de a pessoa fechar não reabre nem troca outro modal; o erro não fecha modal alheio', async () => {
    const { api, store, acoes } = await mount()
    const plano = api.plan.bind(api)
    let soltar: (falhar: boolean) => void = () => undefined
    api.plan = (ids) =>
      new Promise((ok, falha) => {
        soltar = (falhar) => (falhar ? falha(new Error('x')) : ok(plano(ids)))
      })

    // Esc while the plan is loading: the response does not reopen the plan.
    let pronto = acoes.openPlan(['ollama'], 'app')
    expect(store.get().modal).toMatchObject({ type: 'plan', plan: null })
    act(() => fireEvent.keyDown(document, { key: 'Escape' }))
    await act(async () => (soltar(false), await pronto))
    expect(store.get().modal).toBeNull()

    // Another modal came in while the plan was loading: the response does not replace it.
    pronto = acoes.openPlan(['ollama'], 'app')
    const outro = { type: 'remove' as const, key: 'plugin:superpowers@claude-plugins-official' }
    act(() => store.set({ modal: outro }))
    await act(async () => (soltar(false), await pronto))
    expect(store.get().modal).toBe(outro)

    // And the plan error does not close someone else's modal.
    act(() => store.set({ modal: null }))
    pronto = acoes.openPlan(['ollama'], 'app')
    act(() => store.set({ modal: outro }))
    await act(async () => (soltar(true), await pronto))
    expect(store.get().modal).toBe(outro)
  })

  test('pedido de vários itens que espera um plano da própria janela abre depois só com o que não virou tarefa', async () => {
    const { store, evento, acoes } = await mount()
    await act(async () => void (await acoes.openPlan(['ollama'], 'app')))
    evento({ ids: ['ollama', 'kokoro'], from: 'app' })
    expect(store.get().nextRequest).toMatchObject({ ids: ['ollama', 'kokoro'] })

    // The user confirms their plan: the waiting one opens without ollama, which already became a job.
    await act(async () => void (await acoes.confirmPlan()))
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', ids: ['kokoro'], pedido: true }))
    // The agent sends the rest (only kokoro): it is the same request, the modal stays and there is no other warning.
    const plano = store.get().modal
    evento({ ids: ['kokoro'], from: 'app' })
    expect(store.get().modal).toBe(plano)
    expect(store.get().nextRequest).toBeNull()
  })

  test('o mesmo pedido de novo com o modal dele aberto: o modal continua sendo o do pendente e o null o fecha', async () => {
    const pedido: PlanRequest = { ids: ['superpowers'], from: 'link', action: 'remove' }
    const { store, evento } = await mount({ pendente: pedido })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ...pedido })
    expect(store.get().modal).toMatchObject({ type: 'bulk', pedido: true })
    expect(store.get().nextRequest).toBeNull()
    expect(screen.queryByText(/Chegou outro pedido/)).toBeNull()
    evento(null)
    expect(store.get().modal).toBeNull()
  })

  test('o modal de um pedido substituído fecha quando outra janela cria a tarefa que ele atende', async () => {
    const { api, store, evento } = await mount({ pendente: { ids: ['superpowers'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'disable' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', pedido: false })

    // Another window confirmed the previous request: the remove job reaches every window.
    const chave = store.get().scan.entries.find((e) => e.itemId === 'superpowers')!.key
    await act(async () => void (await api.remove(chave)))
    // The previous request's modal closes (confirming again would create another job) and the waiting one opens.
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', ids: ['playwright-mcp'], pedido: true })
  })

  test('outra janela atende parte do pedido aberto aqui: o resto espera sem aviso e o modal fecha com a tarefa', async () => {
    const { api, store, evento } = await mount({ pendente: { ids: ['superpowers', 'playwright-mcp'], from: 'link', action: 'remove' } })
    await screen.findByRole('dialog', { name: /Remover 2 itens\?/ })
    evento({ ids: ['playwright-mcp'], from: 'link', action: 'remove' })
    expect(store.get().modal).toMatchObject({ type: 'bulk', pedido: false })
    expect(store.get().nextRequest).toMatchObject({ ids: ['playwright-mcp'] })
    expect(screen.queryByText(/Chegou outro pedido/)).toBeNull()

    const chave = store.get().scan.entries.find((e) => e.itemId === 'superpowers')!.key
    await act(async () => void (await api.remove(chave)))
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', ids: ['playwright-mcp'], pedido: true })
  })

  test('confirmar o lote do pedido pendente o descarta no agente antes das tarefas', async () => {
    const { api, store, chamadas } = await mount({ pendente: { ids: ['superpowers', 'nao-instalado'], from: 'link', action: 'remove' } })
    const remove = api.remove.bind(api)
    api.remove = async (key) => (chamadas.push('remove'), remove(key))
    const dialog = await screen.findByRole('dialog', { name: /Remover 1 item\?/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover 1 item' }))
    await waitFor(() => expect(chamadas).toEqual(['dismissRequest', 'remove']))
    expect(store.get().modal).toBeNull()
  })

  test('pedido da URL que não abre nada não esconde o pendente do agente', async () => {
    const { store } = await mount({ url: { ids: ['nao-existe'], from: 'site', action: 'remove' }, pendente: { ids: ['playwright-mcp'], from: 'link', action: 'disable' } })
    await screen.findByRole('dialog', { name: /Desligar 1 item\?/ })
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'disable', pedido: true })
  })
})
