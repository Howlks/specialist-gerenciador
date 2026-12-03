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

const totals = (days: number, count: Record<string, number> = {}): UsageTotals => ({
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
async function setup(entries: Entry[], usage: UsageByDays, usageDays: 7 | 30 | 90, over: Partial<SaApi> = {}, jobs: Job[] = []) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  const initial = initialState(boot)
  const store = createStore({ ...initial, lang: 'pt', usage, usageDays, jobs, scan: { ...initial.scan, entries, statuses: {} } })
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

describe('Tokens of the unused items', () => {
  test('a plugin not opened in the drawer gets the number; what stays without a number leaves the sum and the note says how many', async () => {
    const inv = { skills: ['x'], commands: [], agents: [], mcp: [] }
    const entries = [
      ent('p1', { source: 'plugin', kind: 'plugin', id: 'p1@mk', inventory: inv }),
      ent('p2', { source: 'plugin', kind: 'plugin', id: 'p2@mk', inventory: inv }),
      ent('s1', { tokens: 50 }),
      ent('m1', { source: 'mcp', kind: 'mcp' }),
    ]
    const requests: string[] = []
    let active = 0
    let maximum = 0
    const { store, api } = await setup(entries, { 30: totals(30) }, 30, {
      details: async (key: string) => {
        requests.push(key)
        maximum = Math.max(maximum, ++active)
        await new Promise((r) => setTimeout(r, 20))
        active--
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
    expect(requests).toEqual(['p1', 'p2'])
    expect(maximum).toBe(1)
  })
})

describe('Disable all', () => {
  const entries = [ent('a'), ent('b'), ent('c')]
  const usage: UsageByDays = {
    7: totals(7),
    30: totals(30, { 'skill:b': 1 }),
    90: totals(90, { 'skill:b': 1, 'skill:c': 2 }),
  }

  test('disables what the screen shows in the chosen period, not always the 30-day one', async () => {
    for (const days of [7, 30, 90] as const) {
      const { a, pedidos, store } = await setup(entries, usage, days)
      const onScreen = idleEntries(store.get().scan.entries, store.get().usage?.[days]).map((e) => `${e.key}:false`)
      await a.disableIdle()
      expect(pedidos, `${days} dias`).toEqual(onScreen)
    }
    // With 90 days, b and c were used: only a leaves.
    const { a, pedidos } = await setup(entries, usage, 90)
    await a.disableIdle()
    expect(pedidos).toEqual(['a:false'])
  })

  test('skips an item with an active job, marks the others as pending and a second click does not ask again', async () => {
    const { a, pedidos, store } = await setup(entries, usage, 7, {}, [job('j0', ['a'])])
    const first = a.disableIdle()
    expect([...store.get().pending].sort()).toEqual(['b', 'c'])
    const second = a.disableIdle()
    await Promise.all([first, second])
    expect(pedidos.sort()).toEqual(['b:false', 'c:false'])
  })

  test('a request that comes back without a job or fails frees the item; the others go on', async () => {
    const { a, pedidos, store } = await setup(entries, usage, 7, {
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
