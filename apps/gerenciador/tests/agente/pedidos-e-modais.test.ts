// Pedido pendente no agente (#138): quando ele sai, as janelas recebem o evento `request` com null; uma tarefa
// confirmada tira do pedido os itens que ela atende (mesma ação), e ele só sai quando não sobra nenhum.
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
    // O resto de um pedido atendido em parte também vai às janelas.
    c.pendingRequest = { ids: ['x'], from: 'link' }
    expect(eventos).toEqual([{ ev: 'request', data: { ids: ['x'], from: 'link' } }])
    // Cancelar na janela (dismissRequest) também tira o pedido: as outras janelas fecham o modal dele.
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

    // Instalar outro item não apaga o pedido de remover o Superpowers.
    pendente = { ids: ['superpowers'], from: 'link', action: 'remove' }
    await janela('install', ['ollama'], false)
    expect(pendente).not.toBeNull()
    // Desligar o mesmo item também não: a ação é outra.
    await janela('toggle', plugin.key, false)
    expect(pendente).not.toBeNull()
    await janela('remove', plugin.key)
    expect(pendente).toBeNull()

    // Pedido de vários itens atendido em parte: o resto continua pendente (o plano que espera abre com ele).
    pendente = { ids: ['ollama', 'superpowers'], from: 'app' }
    await janela('install', ['ollama'], false)
    expect(pendente).toEqual({ ids: ['superpowers'], from: 'app' })
    await janela('install', ['superpowers', 'ollama'], false)
    expect(pendente).toBeNull()

    // Remover em lote chama remove item a item: o pedido sai só no último.
    const outro: Entry = { ...plugin, key: 'plugin:outro@x', id: 'outro@x', itemId: 'outro' }
    c.entryByKey = (k: string) => [plugin, outro].find((e) => e.key === k) || null
    pendente = { ids: ['superpowers', 'outro'], from: 'link', action: 'remove' }
    await janela('remove', plugin.key)
    expect(pendente).toEqual({ ids: ['outro'], from: 'link', action: 'remove' })
    await janela('remove', outro.key)
    expect(pendente).toBeNull()
  })
})
