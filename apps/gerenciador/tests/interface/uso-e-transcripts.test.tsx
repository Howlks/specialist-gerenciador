/** @vitest-environment jsdom */
// Tela Uso: "Desativar todos" no período da tela, sem pedido repetido, e os tokens dos itens sem uso.
import { afterEach, describe, expect, test } from 'vitest'
import { cleanup } from '@testing-library/react'
import type { SaApi } from '../../src/shared/api'
import type { Entry, Job, UsageByDays, UsageTotals } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { idleEntries } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

const ent = (key: string, over: Partial<Entry> = {}): Entry => ({
  key,
  source: 'skill',
  id: key,
  name: key,
  itemId: null,
  kind: 'skill',
  enabled: true,
  can: { toggle: true, update: false, remove: true, open: true },
  ...over,
})

const totais = (days: number, count: Record<string, number> = {}): UsageTotals => ({
  days,
  from: '',
  count,
  last: Object.fromEntries(Object.keys(count).map((k) => [k, '2026-11-20'])),
  perDay: {},
  updatedAt: null,
  files: 1,
})

const job = (id: string, targets: string[], state: Job['state'] = 'running'): Job => ({
  id,
  kind: 'toggle' as Job['kind'],
  title: id,
  targets,
  state,
  createdAt: '2026-11-30T00:00:00Z',
  steps: [],
  log: [],
  approval: null,
  results: {},
})

/** Estado da janela com estas coisas instaladas, este uso e o período da tela. */
async function montar(entries: Entry[], usage: UsageByDays, usageDays: 7 | 30 | 90, over: Partial<SaApi> = {}, jobs: Job[] = []) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  const inicial = initialState(boot)
  const store = createStore({ ...inicial, lang: 'pt', usage, usageDays, jobs, scan: { ...inicial.scan, entries, statuses: {} } })
  const pedidos: string[] = []
  const api = {
    ...demo,
    toggle: async (key: string, on: boolean) => {
      pedidos.push(`${key}:${on}`)
      await new Promise((r) => setTimeout(r, 10))
      return job('j-' + key, [key])
    },
    ...over,
  } as SaApi
  return { store, api, pedidos, a: createActions(store, api) }
}

afterEach(() => cleanup())

describe('Desativar todos', () => {
  const entries = [ent('a'), ent('b'), ent('c')]
  const usage: UsageByDays = {
    7: totais(7),
    30: totais(30, { 'skill:b': 1 }),
    90: totais(90, { 'skill:b': 1, 'skill:c': 2 }),
  }

  test('desliga o que a tela mostra no período escolhido, não sempre o de 30 dias', async () => {
    for (const dias of [7, 30, 90] as const) {
      const { a, pedidos, store } = await montar(entries, usage, dias)
      const naTela = idleEntries(store.get().scan.entries, store.get().usage?.[dias]).map((e) => `${e.key}:false`)
      await a.disableIdle()
      expect(pedidos, `${dias} dias`).toEqual(naTela)
    }
    // Com 90 dias, b e c foram usados: só a sai.
    const { a, pedidos } = await montar(entries, usage, 90)
    await a.disableIdle()
    expect(pedidos).toEqual(['a:false'])
  })

  test('pula item com tarefa ativa, marca os outros como pendentes e um segundo clique não pede de novo', async () => {
    const { a, pedidos, store } = await montar(entries, usage, 7, {}, [job('j0', ['a'])])
    const primeiro = a.disableIdle()
    expect([...store.get().pending].sort()).toEqual(['b', 'c'])
    const segundo = a.disableIdle()
    await Promise.all([primeiro, segundo])
    expect(pedidos.sort()).toEqual(['b:false', 'c:false'])
  })

  test('pedido que volta sem tarefa ou falha solta o item; os outros seguem', async () => {
    const { a, pedidos, store } = await montar(entries, usage, 7, {
      toggle: async (key: string, on: boolean) => {
        pedidos.push(`${key}:${on}`)
        if (key === 'a') return null
        if (key === 'b') throw new Error('caiu')
        return job('j-' + key, [key])
      },
    })
    await a.disableIdle()
    expect(pedidos).toEqual(['a:false', 'b:false', 'c:false'])
    // a e b não ganharam tarefa: não ficam ocupados esperando um evento que não vem. c espera o evento da tarefa.
    expect([...store.get().pending]).toEqual(['c'])
  })
})
