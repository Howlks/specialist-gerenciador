/** @vitest-environment jsdom */
// The window trades the code after the # for its key, sends the key on every call and, without a key, warns and offers to open
// a window that can confirm. Fake network: nothing leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { EVENTO_SEM_CHAVE, criarApiHttp, reivindicarJanela } from '../../src/interface/src/api/http'
import { AppProvider } from '../../src/interface/src/state/context'
import { createActions } from '../../src/interface/src/state/actions'
import { busyKeys } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('chave da janela', () => {
  test('troca o código do # pela chave, limpa a URL e manda a chave em cada chamada', async () => {
    history.replaceState(null, '', '/?instalar=ollama#sa-janela=' + 'c'.repeat(32))
    const pedidos: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      pedidos.push({ url, init })
      if (url === '/api/janela') return Response.json({ janela: 'k'.repeat(43) })
      return Response.json({ ok: true, valor: { id: '1' } })
    })
    expect(await reivindicarJanela()).toBe(true)
    expect(location.hash).toBe('')
    expect(location.search).toBe('?instalar=ollama')
    expect(JSON.parse(String(pedidos[0]!.init.body))).toEqual({ codigo: 'c'.repeat(32) })
    await criarApiHttp().install(['ollama'])
    expect((pedidos[1]!.init.headers as Record<string, string>)['x-sa-janela']).toBe('k'.repeat(43))
  })

  test('sem a chave, a mudança não roda: a chamada volta vazia e a janela avisa', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, erro: 'confirmar' }, { status: 403 }))
    let avisou = false
    window.addEventListener(EVENTO_SEM_CHAVE, () => (avisou = true), { once: true })
    expect(await criarApiHttp().remove('plugin:x')).toBeNull()
    expect(avisou).toBe(true)
  })

  test('o aviso aparece e o botão pede ao agente uma janela que pode confirmar', async () => {
    const api = createDemoApi()
    let pediu = 0
    api.pedirJanela = async () => void pediu++
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE))
    expect(await screen.findByText(/não pode confirmar mudanças/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o gerenciador' }))
    await waitFor(() => expect(pediu).toBe(1))
  })
})

describe('403 "confirmar": a janela não finge que a tarefa entrou na fila (R8)', () => {
  async function montar() {
    const demo = createDemoApi()
    const boot = await demo.boot()
    // Like the HTTP client: without the window key, the call comes back empty.
    const chamadas: string[] = []
    const vazia = (nome: string) => async () => (chamadas.push(nome), null)
    const instalacoes: unknown[][] = []
    const api = { ...demo, update: vazia('update'), toggle: vazia('toggle'), remove: vazia('remove'), install: async (...args: unknown[]) => (chamadas.push('install'), instalacoes.push(args), null) }
    const skill = { key: 'skill:parada', source: 'skill' as const, id: 'parada', itemId: null, kind: 'skill' as const, name: 'Parada', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const state = initialState(boot)
    const store = createStore({
      ...state,
      lang: 'pt',
      view: 'discover',
      scan: { ...state.scan, entries: [skill] },
      usage: { 30: { days: 30, from: '', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 } } as never,
    })
    return { store, chamadas, instalacoes, skill, a: createActions(store, api) }
  }

  test('update, updateAll, toggle, disableIdle e remove: nada de "Na fila", a tela fica e o item não fica ocupado', async () => {
    const { store, chamadas, skill, a } = await montar()
    await a.update([skill.key])
    await a.updateAll()
    await a.toggle(skill.key)
    await a.disableIdle()
    store.set({ modal: { type: 'remove', key: skill.key } })
    await a.remove(skill.key)
    expect(chamadas).toEqual(['update', 'update', 'toggle', 'toggle', 'remove'])
    expect(store.get().toasts).toEqual([])
    expect(store.get().view).toBe('discover')
    expect([...store.get().pending]).toEqual([])
    expect(busyKeys(store.get().jobs, store.get().pending).has(skill.key)).toBe(false)
  })

  test('confirmPlan: o plano continua aberto, sem ir para a Fila, e a chamada leva a marca "li os avisos"', async () => {
    const { store, chamadas, instalacoes, a } = await montar()
    const plano = { type: 'plan' as const, ids: ['ollama'], from: 'app' as const, plan: null }
    store.set({ modal: plano })
    await a.confirmPlan(true)
    expect(chamadas).toEqual(['install'])
    expect(instalacoes).toEqual([[['ollama'], true]])
    expect(store.get().view).toBe('discover')
    expect(store.get().modal).toBe(plano)
    expect(store.get().toasts).toEqual([])
  })

  test('com o agente respondendo, o fluxo de sempre segue: avisa que entrou na fila e vai para a Fila', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const job = { id: 'j1', kind: 'update', title: 't', targets: [], state: 'queued', createdAt: '', steps: [], log: [], approval: null, results: {} } as never
    const store = createStore({ ...initialState(boot), lang: 'pt', view: 'discover' })
    const a = createActions(store, { ...demo, update: async () => job, install: async () => job })
    await a.update([])
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Na fila. Acompanhe em Fila.'])
    await a.updateAll()
    expect(store.get().view).toBe('activity')
  })
})

describe('403 "confirmar": o aviso e as ações sem a chave (#131)', () => {
  test('o evento diz se o pedido ficou guardado, e o texto de "guardado" só aparece quando ficou', async () => {
    const api = createDemoApi()
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: false } }))
    expect(await screen.findByText(/Nada foi guardado/)).toBeTruthy()
    expect(screen.queryByText(/ficou guardado/)).toBeNull()
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
  })

  test('o cliente HTTP repassa o "guardado" do agente no evento', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, erro: 'confirmar', guardado: true }, { status: 403 }))
    const detalhes: unknown[] = []
    window.addEventListener(EVENTO_SEM_CHAVE, (e) => detalhes.push((e as CustomEvent).detail), { once: true })
    await criarApiHttp().webForget('skill:x')
    expect(detalhes).toEqual([{ guardado: true }])
  })

  test('com chamadas vazias (403), nenhuma ação lê campo de null nem finge que deu certo', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const vazia = async () => null
    const api = { ...demo, webForget: vazia, webExport: vazia, settings: vazia, accountErase: vazia, accountLogin: vazia, accountLogout: vazia, accountDismiss: vazia, accountSync: vazia, mark: vazia, clearJobs: vazia, ignoreVersion: vazia, rollback: vazia, remove: vazia, toggle: vazia, update: vazia } as never as typeof demo
    const entry = { key: 'skill:x', source: 'skill' as const, id: 'x', itemId: 'ollama', kind: 'skill' as const, name: 'X', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const base = initialState(boot)
    const store = createStore({ ...base, lang: 'pt', view: 'discover', web: [{ key: 'skill:x', name: 'X', at: '', files: [] }] as never, scan: { ...base.scan, entries: [entry] } })
    const a = createActions(store, api)
    const antes = store.get()
    const { createSyncActions } = await import('../../src/interface/src/state/sync-actions')
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const sync = createSyncActions(store, api, a.toast)
    const req = createRequestActions(store, api, a.toast)

    await a.webForget('skill:x')
    await a.webExport('skill:x')
    await a.saveSettings({ theme: 'dark' })
    await a.mark('ollama')
    await a.clearJobs()
    await sync.logout()
    await sync.login()
    await sync.dismissChosen('ollama')
    await sync.erase()
    await req.ignoreVersion('skill:x', '1', 'ok')
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    store.set({ modal: { type: 'bulk', action: 'remove', ids: ['ollama'], from: 'link' } })
    await req.confirmBulk('feito')

    const depois = store.get()
    expect(depois.web).toBe(antes.web)
    expect(depois.settings).toBe(antes.settings)
    expect(depois.account).toBe(antes.account)
    expect(depois.registry).toBe(antes.registry)
    expect(depois.jobs).toBe(antes.jobs)
    expect(depois.scan).toBe(antes.scan)
    expect(depois.view).toBe('discover')
    // Only a rollback with an empty return and no window bar warns (no steps or no previous version).
    expect(depois.toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })

  test('voltar versão vazio com a faixa de janela já aberta não avisa de novo', async () => {
    const demo = createDemoApi()
    const api = { ...demo, rollback: async () => null } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt', needWindow: true })
    const a = createActions(store, api)
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const req = createRequestActions(store, api, a.toast)
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    expect(store.get().toasts).toEqual([])
  })

  test('um 403 sem pedido guardado não desfaz o aviso de pedido guardado', async () => {
    const api = createDemoApi()
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: false } }))
    await waitFor(() => expect(store.get().needSaved).toBe(true))
    expect(screen.queryByText(/Nada foi guardado/)).toBeNull()
  })

  test('voltar versão e ações em lote: erro da chamada vira aviso e nada diz que entrou na fila', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const falha = async () => {
      throw new Error('x')
    }
    const api = { ...demo, rollback: falha, remove: falha } as never as typeof demo
    const entry = { key: 'skill:x', source: 'skill' as const, id: 'x', itemId: 'ollama', kind: 'skill' as const, name: 'X', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const base = initialState(boot)
    const store = createStore({ ...base, lang: 'pt', view: 'discover', scan: { ...base.scan, entries: [entry] } })
    const a = createActions(store, api)
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const req = createRequestActions(store, api, a.toast)
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    store.set({ modal: { type: 'bulk', action: 'remove', ids: ['ollama'], from: 'link' } })
    await req.confirmBulk('feito')
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.', 'Não consegui fazer isso agora.'])
    expect(store.get().view).toBe('discover')
  })
})
