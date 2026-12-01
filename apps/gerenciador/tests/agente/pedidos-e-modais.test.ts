// Pending request in the agent (#138): when it leaves, the windows get the `request` event with null; a confirmed
// job removes from the request the items it covers (same action), and the request only leaves when none remain.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { criarRpc } from '../../src/agente/rpc'
import { createRegistry, createSettings } from '../../src/agente/store'
import type { Entry, PlanRequest } from '../../src/shared/types'

const tmp = (p = 'sa-pedidos-') => mkdtempSync(join(tmpdir(), p))

describe('pedido pendente no agente', () => {
  test('o pedido que sai manda o evento request com null, uma vez só', async () => {
    const ctx = createEnv({ home: tmp(), os: 'linux', env: {} })
    const settings = createSettings(ctx)
    const eventos: { ev: string; data: unknown }[] = []
    const c = createController({
      ctx,
      here: tmp('sa-threads-'),
      settings,
      registry: createRegistry(ctx),
      lang: () => 'pt',
      version: '0.0.0',
      emit: (ev, data) => void eventos.push({ ev, data }),
      fetch: async () => {
        throw new Error('sem rede')
      },
      openUrl: () => undefined,
      trash: async () => false,
    })
    const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    // The rest of a partly covered request also goes to the windows.
    c.pendingRequest = { ids: ['x'], from: 'link' }
    expect(eventos).toEqual([{ ev: 'request', data: { ids: ['x'], from: 'link' } }])
    // Cancelling in the window (dismissRequest) also removes the request: the other windows close its modal.
    await rpc.chamar('dismissRequest', [], { idiomas: [], confirmado: false })
    expect(c.pendingRequest).toBeNull()
    expect(eventos.slice(1)).toEqual([{ ev: 'request', data: null }])
    await rpc.chamar('dismissRequest', [], { idiomas: [], confirmado: false })
    expect(eventos).toHaveLength(2)
  })

  test('tarefa confirmada tira do pedido só os itens que ela atende', async () => {
    const can = { toggle: true, update: true, remove: true, open: true }
    const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
    let pendente: PlanRequest | null = null
    const c = {
      index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
      catalog: { pacotes: [] },
      hw: null,
      get pendingRequest() {
        return pendente
      },
      set pendingRequest(r: PlanRequest | null) {
        pendente = r
      },
      entryByKey: (k: string) => (k === plugin.key ? plugin : null),
      ops: {
        installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
        toggleSteps: () => [{ k: 'header', key: plugin.key }],
        removeSteps: () => [{ k: 'header', key: plugin.key }],
      },
      jobs: { add: (j: object) => ({ id: '1', ...j }) },
    }
    const rpc = criarRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true })

    // Installing another item does not delete the request to remove Superpowers.
    pendente = { ids: ['superpowers'], from: 'link', action: 'remove' }
    await janela('install', ['ollama'], false)
    expect(pendente).not.toBeNull()
    // Disabling the same item does not either: the action is different.
    await janela('toggle', plugin.key, false)
    expect(pendente).not.toBeNull()
    await janela('remove', plugin.key)
    expect(pendente).toBeNull()

    // A request for several items partly covered: the rest stays pending (the waiting plan opens with it).
    pendente = { ids: ['ollama', 'superpowers'], from: 'app' }
    await janela('install', ['ollama'], false)
    expect(pendente).toEqual({ ids: ['superpowers'], from: 'app' })
    await janela('install', ['superpowers', 'ollama'], false)
    expect(pendente).toBeNull()

    // Bulk remove calls remove item by item: the request leaves only on the last one.
    const outro: Entry = { ...plugin, key: 'plugin:outro@x', id: 'outro@x', itemId: 'outro' }
    c.entryByKey = (k: string) => [plugin, outro].find((e) => e.key === k) || null
    pendente = { ids: ['superpowers', 'outro'], from: 'link', action: 'remove' }
    await janela('remove', plugin.key)
    expect(pendente).toEqual({ ids: ['outro'], from: 'link', action: 'remove' })
    await janela('remove', outro.key)
    expect(pendente).toBeNull()
  })
})
