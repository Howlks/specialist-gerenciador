// Queue (#136): "Limpar" sends the new list to every window, through the `jobs` event.
import { describe, expect, test } from 'vitest'
import { createRpc } from '../../src/agent/rpc'
import type { Job } from '../../src/shared/types'

const job = (id: string, state: Job['state']): Job => ({
  id, kind: 'install', title: id, targets: [], state, createdAt: '2026-11-30T00:00:00Z', steps: [], log: [], approval: null, results: {},
})

describe('clear the queue', () => {
  test('clearJobs removes the finished ones and sends the jobs event with the list that is left', async () => {
    let list = [job('a', 'done'), job('b', 'running'), job('c', 'error')]
    const sent: { ev: string; data: unknown }[] = []
    const c = {
      jobs: {
        clearFinished: () => void (list = list.filter((j) => j.state === 'running')),
        list: () => list,
      },
      send: (ev: string, data: unknown) => void sent.push({ ev, data }),
    }
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const r = await rpc.chamar('clearJobs', [], { idiomas: [], confirmado: true })
    expect(r).toEqual([list[0]])
    expect(sent).toEqual([{ ev: 'jobs', data: [list[0]] }])
  })

  test('without the window key, nothing leaves and no event goes', async () => {
    const sent: unknown[] = []
    let cleaned = false
    const c = { jobs: { clearFinished: () => void (cleaned = true), list: () => [] }, send: (...a: unknown[]) => void sent.push(a) }
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    await rpc.chamar('clearJobs', [], { idiomas: [], confirmado: false }).catch(() => undefined)
    expect(cleaned).toBe(false)
    expect(sent).toEqual([])
  })
})
