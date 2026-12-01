// Uso no agente: a regra de uso por coisa (uma só), a leitura dos transcripts e o índice.
import { describe, expect, test } from 'vitest'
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
