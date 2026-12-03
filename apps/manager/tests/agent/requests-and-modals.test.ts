// Pending request in the agent (#138): when it leaves, the windows get the `request` event with null; a confirmed
// job removes from the request the items it covers (same action), and the request only leaves when none remain.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry, PlanRequest } from '../../src/shared/types'

const tmp = (p = 'sa-pedidos-') => mkdtempSync(join(tmpdir(), p))

describe('pending request in the agent', () => {
  test('the request that leaves sends the request event with null, only once', async () => {
    const ctx = createEnv({ home: tmp(), os: 'linux', env: {} })
    const settings = createSettings(ctx)
    const events: { ev: string; data: unknown }[] = []
    const c = createController({
      ctx,
      here: tmp('sa-threads-'),
      settings,
      registry: createRegistry(ctx),
      lang: () => 'pt',
      version: '0.0.0',
      emit: (ev, data) => void events.push({ ev, data }),
      fetch: async () => {
        throw new Error('sem rede')
      },
      openUrl: () => undefined,
      trash: async () => false,
    })
    const rpc = createRpc({ c, ctx, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    // The rest of a partly covered request also goes to the windows.
    c.pendingRequest = { ids: ['x'], from: 'link' }
    expect(events).toEqual([{ ev: 'request', data: { ids: ['x'], from: 'link' } }])
    // Cancelling in the window (dismissRequest) also removes the request: the other windows close its modal.
    await rpc.chamar('dismissRequest', [], { idiomas: [], confirmado: false })
    expect(c.pendingRequest).toBeNull()
    expect(events.slice(1)).toEqual([{ ev: 'request', data: null }])
    await rpc.chamar('dismissRequest', [], { idiomas: [], confirmado: false })
    expect(events).toHaveLength(2)
  })

  test('a confirmed job removes from the request only the items it handles', async () => {
    const can = { toggle: true, update: true, remove: true, open: true }
    const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
    let pending: PlanRequest | null = null
    const c = {
      index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
      catalog: { pacotes: [] },
      hw: null,
      get pendingRequest() {
        return pending
      },
      set pendingRequest(r: PlanRequest | null) {
        pending = r
      },
      entryByKey: (k: string) => (k === plugin.key ? plugin : null),
      ops: {
        installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
        toggleSteps: () => [{ k: 'header', key: plugin.key }],
        removeSteps: () => [{ k: 'header', key: plugin.key }],
      },
      jobs: { add: (j: object) => ({ id: '1', ...j }) },
    }
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.chamar(method, args, { idiomas: [], confirmado: true })

    // Installing another item does not delete the request to remove Superpowers.
    pending = { ids: ['superpowers'], from: 'link', action: 'remove' }
    await appWindow('install', ['ollama'], false)
    expect(pending).not.toBeNull()
    // Disabling the same item does not either: the action is different.
    await appWindow('toggle', plugin.key, false)
    expect(pending).not.toBeNull()
    await appWindow('remove', plugin.key)
    expect(pending).toBeNull()

    // A request for several items partly covered: the rest stays pending (the waiting plan opens with it).
    pending = { ids: ['ollama', 'superpowers'], from: 'app' }
    await appWindow('install', ['ollama'], false)
    expect(pending).toEqual({ ids: ['superpowers'], from: 'app' })
    await appWindow('install', ['superpowers', 'ollama'], false)
    expect(pending).toBeNull()

    // Bulk remove calls remove item by item: the request leaves only on the last one.
    const other: Entry = { ...plugin, key: 'plugin:outro@x', id: 'outro@x', itemId: 'outro' }
    c.entryByKey = (k: string) => [plugin, other].find((e) => e.key === k) || null
    pending = { ids: ['superpowers', 'outro'], from: 'link', action: 'remove' }
    await appWindow('remove', plugin.key)
    expect(pending).toEqual({ ids: ['outro'], from: 'link', action: 'remove' })
    await appWindow('remove', other.key)
    expect(pending).toBeNull()
  })
})
