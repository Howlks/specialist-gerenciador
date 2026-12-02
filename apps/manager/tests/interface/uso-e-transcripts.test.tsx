/** @vitest-environment jsdom */
// Usage screen: "Desativar todos" in the screen's period, with no repeated request, and the tokens of the items with no usage.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Entry, Job, UsageByDays, UsageTotals } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { AppProvider } from '../../src/interface/src/state/context'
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

/** Window state with these things installed, this usage and the screen's period. */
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

describe('Tokens dos itens sem uso', () => {
  test('plugin não aberto na gaveta ganha o número; o que fica sem número sai da soma e a nota diz quantos', async () => {
    const inv = { skills: ['x'], commands: [], agents: [], mcp: [] }
    const entries = [
      ent('p1', { source: 'plugin', kind: 'plugin', id: 'p1@mk', inventory: inv }),
      ent('p2', { source: 'plugin', kind: 'plugin', id: 'p2@mk', inventory: inv }),
      ent('s1', { tokens: 50 }),
      ent('m1', { source: 'mcp', kind: 'mcp' }),
    ]
    const pedidos: string[] = []
    let ativos = 0
    let maximo = 0
    const { store, api } = await montar(entries, { 30: totais(30) }, 30, {
      details: async (key: string) => {
        pedidos.push(key)
        maximo = Math.max(maximo, ++ativos)
        await new Promise((r) => setTimeout(r, 20))
        ativos--
        return key === 'p1' ? { tokens: 300 } : null
      },
    })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    expect(await screen.findByText('~300 tokens')).toBeTruthy()
    expect(screen.getByText('~50 tokens')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('sem estimativa')).toHaveLength(2))
    expect(screen.getByText('Os que têm estimativa ocupam cerca de 350 tokens em toda sessão do Claude Code. 2 itens sem estimativa ficam fora da soma.')).toBeTruthy()
    // One plugin at a time, and only plugins: a loose skill already has the estimate and a connector has no number.
    expect(pedidos).toEqual(['p1', 'p2'])
    expect(maximo).toBe(1)
  })
})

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
    // With 90 days, b and c were used: only a leaves.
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
    // a and b got no job: they do not stay busy waiting for an event that does not come. c waits for the job's event.
    expect([...store.get().pending]).toEqual(['c'])
  })
})
