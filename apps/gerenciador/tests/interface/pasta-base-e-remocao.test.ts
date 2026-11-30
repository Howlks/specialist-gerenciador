/** @vitest-environment jsdom */
// Pasta base e remoção de itens (#132), na janela. Agente falso.
import { describe, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { createStore, initialState } from '../../src/interface/src/state/store'

describe('abrir pasta ou arquivo', () => {
  test('caminho que não existe (pasta base antes da primeira instalação, .zip apagado) avisa', async () => {
    const demo = createDemoApi()
    const pedidos: unknown[] = []
    const api = { ...demo, open: async (t: unknown) => (pedidos.push(t), false) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa/SpecialistAgent' })
    await a.open({ reveal: '/casa/SpecialistAgent/Para a web/x.zip' })
    expect(pedidos).toHaveLength(2)
    expect(store.get().toasts.map((t) => t.text)).toEqual([
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
    ])
  })

  test('abriu, ou faltou a chave da janela: nenhum aviso de "não achei"', async () => {
    const demo = createDemoApi()
    const respostas = [true, null]
    const api = { ...demo, open: async () => respostas.shift() } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa' })
    await a.open({ path: '/casa' })
    expect(store.get().toasts).toEqual([])
  })
})
