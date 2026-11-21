/** @vitest-environment jsdom */
// A janela troca o código do # pela chave dela, manda a chave em cada chamada e, sem chave, avisa e oferece abrir
// uma janela que pode confirmar. Rede falsa: nada sai do teste.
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
    // Como o cliente HTTP: sem a chave da janela, a chamada volta vazia.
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
