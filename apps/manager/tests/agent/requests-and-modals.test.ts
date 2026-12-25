// Pending request in the agent (#138): when it leaves, the windows get the `request` event with null; a confirmed
// job removes from the request the items it covers (same action), and the request only leaves when none remain.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createLog } from '../../src/agent/log'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry, PlanRequest } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = (p = 'sa-pedidos-') => tempFolder(p)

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
    const rpc = createRpc({ c, ctx, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    // The rest of a partly covered request also goes to the windows.
    c.pendingRequest = { ids: ['x'], from: 'link' }
    expect(events).toEqual([{ ev: 'request', data: { ids: ['x'], from: 'link' } }])
    // Cancelling in the window (dismissRequest) also removes the request: the other windows close its modal.
    await rpc.call('dismissRequest', [], { languages: [], confirmed: false })
    expect(c.pendingRequest).toBeNull()
    expect(events.slice(1)).toEqual([{ ev: 'request', data: null }])
    await rpc.call('dismissRequest', [], { languages: [], confirmed: false })
    expect(events).toHaveLength(2)
  })

  test('a no to a profile request goes to every window: only with the key, and only in the shape of the request (core/profile-requests.md R6)', async () => {
    const sent: unknown[] = []
    const rpc = createRpc({ c: { index: { byId: {} } }, ctx: createEnv({ home: tmp(), os: 'linux', env: {} }), settings: {}, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt', profileAnswered: (r: unknown) => sent.push(r) } as never)
    const say = (r: unknown, confirmed = true) => rpc.call('dismissProfileRequest', [r], { languages: [], confirmed })
    await say({ profile: { id: 'web', ai: 'claude' } })
    await say({ restore: { ai: 'codex' } })
    await expect(say({ restore: { ai: 'claude' } }, false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    await expect(say({ restore: { ai: 'claude' }, more: 1 })).rejects.toThrow('profile')
    expect(sent).toEqual([{ profile: { id: 'web', ai: 'claude' } }, { restore: { ai: 'codex' } }])
  })

  test('a confirmed job removes from the request only the items it handles', async () => {
    const can = { toggle: true, update: true, remove: true, open: true }
    const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
    let pending: PlanRequest | null = null
    const c = {
      index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } }, installedIndex: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
      catalog: { packs: [] },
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
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true })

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

  test('each job carries its source for the log: the request it handles (connector, call without the key) or the window', async () => {
    const can = { toggle: true, update: true, remove: true, open: true }
    const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
    const added: { kind: string; meta?: { source?: string } }[] = []
    const c = {
      index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } }, installedIndex: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
      catalog: { packs: [] },
      hw: null,
      pendingRequest: null as PlanRequest | null,
      entryByKey: (k: string) => (k === plugin.key ? plugin : null),
      ops: {
        installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
        removeSteps: () => [{ k: 'header', key: plugin.key }],
      },
      jobs: { add: (j: { kind: string; meta?: { source?: string } }) => (added.push(j), { id: '1', ...j }) },
    }
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true })
    await appWindow('install', ['ollama'], false)
    c.pendingRequest = { ids: ['ollama'], from: 'app' }
    await appWindow('install', ['ollama'], false)
    c.pendingRequest = { ids: ['superpowers'], from: 'link', action: 'remove' }
    await appWindow('remove', plugin.key)
    expect(added.map((j) => [j.kind, j.meta?.source])).toEqual([
      ['install', 'window'],
      ['install', 'connector'],
      ['remove', 'link'],
    ])
  })

  test('a request from the window address carries the source the window sends: site, terminal or link; anything else is window; the pending request wins (log R11)', async () => {
    const can = { toggle: true, update: true, remove: true, open: true }
    const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
    const added: { kind: string; meta?: { source?: string } }[] = []
    const c = {
      index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } }, installedIndex: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
      catalog: { packs: [] },
      hw: null,
      pendingRequest: null as PlanRequest | null,
      entryByKey: (k: string) => (k === plugin.key ? plugin : null),
      ops: {
        installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
        removeSteps: () => [{ k: 'header', key: plugin.key }],
        toggleSteps: () => [{ k: 'header', key: plugin.key }],
      },
      versions: { previous: () => ({ key: plugin.key, how: 'git', commit: 'abc' }) },
      jobs: { add: (j: { kind: string; meta?: { source?: string } }) => (added.push(j), { id: '1', ...j }) },
    }
    const rpc = createRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true })
    await appWindow('install', ['ollama'], false, undefined, 'site')
    await appWindow('install', ['ollama'], false, undefined, 'terminal')
    await appWindow('toggle', plugin.key, false, 'site')
    await appWindow('remove', plugin.key, 'link')
    await appWindow('remove', plugin.key, 'connector')
    await appWindow('remove', plugin.key, { evil: true })
    c.pendingRequest = { ids: ['ollama'], from: 'app' }
    await appWindow('install', ['ollama'], false, undefined, 'site')
    expect(added.map((j) => [j.kind, j.meta?.source])).toEqual([
      ['install', 'site'],
      ['install', 'terminal'],
      ['disable', 'site'],
      ['remove', 'link'],
      ['remove', 'window'],
      ['remove', 'window'],
      ['install', 'connector'],
    ])
  })

  test('a finished job writes one job line in the log: action, ids, result and source, without commands or paths (log R8)', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const c = createController({
      ctx,
      here: tmp('sa-threads-'),
      settings: createSettings(ctx),
      registry: createRegistry(ctx),
      lang: () => 'pt',
      version: '0.0.0',
      emit: () => undefined,
      fetch: async () => {
        throw new Error('sem rede')
      },
      openUrl: () => undefined,
      trash: async () => false,
      log: createLog({ dir: ctx.logsDir }),
    })
    c.jobs.add({ kind: 'remove', title: 'Remover X', steps: [{ k: 'header', key: 'skill:x', label: 'X' }], targets: ['skill:x'], meta: { source: 'connector' } })
    c.jobs.add({ kind: 'enable', title: 'Ligar Y', steps: [{ k: 'header', key: 'skill:y', label: 'Y' }], targets: ['skill:y'] })
    const lines = () =>
      existsSync(join(ctx.logsDir, 'agent.log'))
        ? readFileSync(join(ctx.logsDir, 'agent.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l.message === 'job')
        : []
    // Both jobs run one after the other in the queue: a slow CI machine needs more than the default second.
    await vi.waitFor(() => expect(lines()).toHaveLength(2), { timeout: 10_000 })
    expect(lines()).toEqual([
      expect.objectContaining({ level: 'info', action: 'remove', ids: ['skill:x'], result: 'done', source: 'connector' }),
      expect.objectContaining({ level: 'info', action: 'enable', ids: ['skill:y'], result: 'done', source: 'window' }),
    ])
    expect(Object.keys(lines()[0]).sort()).toEqual(['action', 'ids', 'level', 'message', 'pid', 'result', 'service', 'source', 'ts'])
  })
})
