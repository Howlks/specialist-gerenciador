// Uso no agente: a regra de uso por coisa (uma só), a leitura dos transcripts e o índice.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { criarRpc } from '../../src/agente/rpc'
import { createRegistry, createSettings } from '../../src/agente/store'
import * as usage from '../../src/agente/usage'
import { usageOf } from '../../src/interface/src/state/derived'
import type { Entry, UsageTotals } from '../../src/shared/types'

const ent = (over: Partial<Entry>): Entry => ({
  key: 'k',
  source: 'skill',
  id: 'x',
  name: 'x',
  itemId: null,
  kind: 'skill',
  enabled: true,
  can: { toggle: true, update: false, remove: true, open: true },
  ...over,
})

const totais = (count: Record<string, number>, last: Record<string, string> = {}): UsageTotals => ({
  days: 30,
  from: '2026-11-01',
  count,
  last: { ...Object.fromEntries(Object.keys(count).map((k) => [k, '2026-11-20'])), ...last },
  perDay: {},
  updatedAt: null,
  files: 1,
})

/** Agente numa casa falsa, com a thread do uso trocada por `corpo`. Cada thread iniciada deixa uma marca em `inicios`. */
function agenteComUso(corpo: string) {
  const home = mkdtempSync(join(tmpdir(), 'sa-uso-'))
  const here = mkdtempSync(join(tmpdir(), 'sa-uso-threads-'))
  const inicios = join(here, 'inicios.txt')
  writeFileSync(inicios, '')
  const cabeca = `import { parentPort, workerData } from 'node:worker_threads'\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(inicios)}, 'x')\nconst post = (m) => parentPort.postMessage(m)\n`
  writeFileSync(join(here, 'usage-worker.mjs'), cabeca + corpo)
  writeFileSync(join(here, 'hw-worker.mjs'), cabeca + 'post(null)')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const c = createController({
    ctx,
    here,
    settings,
    registry: createRegistry(ctx),
    lang: () => 'pt',
    version: '0.0.0',
    emit: () => undefined,
    fetch: async () => {
      throw new Error('sem rede')
    },
    openUrl: () => undefined,
    trash: async () => false,
  })
  const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
  const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<unknown>
  return { c, janela, inicios: () => readFileSync(inicios, 'utf8').length }
}

describe('leitura do uso no agente', () => {
  test('pedidos durante uma leitura esperam a mesma thread; depois dela, "Ler de novo" lê de novo', async () => {
    const { c, janela, inicios } = agenteComUso("setTimeout(() => post({ type: 'done', totals: { 30: { files: 1 } } }), 300)")
    const inicio = c.refreshUsage()
    const clique = janela('usage', true)
    const outro = c.refreshUsage()
    const [a, b, d] = await Promise.all([inicio, clique, outro])
    expect(inicios()).toBe(1)
    expect(b).toBe(a)
    expect(d).toBe(a)
    await janela('usage', true)
    expect(inicios()).toBe(2)
  })
})

describe('uso por coisa instalada (R9, R10)', () => {
  test('a regra existe uma vez só: o agente não tem outra cópia', () => {
    expect(Object.keys(usage)).not.toContain('usageForEntry')
  })

  test('pasta, programa e marcado não têm uso; skill solta soma skill e comando; conector pelo nome', () => {
    const t = totais({ 'skill:minha': 2, 'cmd:minha': 1, 'mcp:play': 3 })
    for (const source of ['folder', 'program', 'manual'] as const) expect(usageOf(ent({ source, id: 'minha' }), t), source).toBeNull()
    expect(usageOf(ent({ source: 'skill', id: 'minha' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
    expect(usageOf(ent({ source: 'mcp', id: 'play', kind: 'mcp' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
  })

  test('plugin: chaves com o prefixo do nome contam, e o último uso olha o índice todo, não só a janela', () => {
    const plugin = ent({ source: 'plugin', kind: 'plugin', id: 'sp@mk', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } })
    const t = totais({ 'skill:tdd': 1, 'cmd:sp:plan': 2 }, { 'agent:sp:rev': '2026-11-25' })
    expect(usageOf(plugin, t)).toEqual({ uses: 3, last: '2026-11-25' })
  })
})
