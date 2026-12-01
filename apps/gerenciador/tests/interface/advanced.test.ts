// Advanced use in the manager's plan: which packs ask for the warning.
import { describe, expect, test } from 'vitest'
import type { Pack } from '../../src/shared/catalog'
import { advancedPacksForPlan } from '../../src/interface/src/lib/catalog'

const pack = (id: string, mods: string[], avancado?: number): Pack => ({ id, name: id, goal: '', tema: 'x', mods, ...(avancado ? { avancado, risco: 'risco' } : {}) }) as Pack
const packs = [pack('comum', ['a', 'b']), pack('marcado', ['a', 'b'], 1), pack('reversa', ['r1', 'r2'], 1)]

describe('packs de uso avançado no plano', () => {
  test('pack marcado pedido inteiro avisa, mesmo sem item exclusivo dele', () => {
    expect(advancedPacksForPlan(['a', 'b'], ['a', 'b'], packs).map((p) => p.id)).toEqual(['marcado'])
  })
  test('item que só existe em pack marcado avisa sozinho; parte de pack sem item exclusivo não avisa', () => {
    expect(advancedPacksForPlan(['r1'], ['r1'], packs).map((p) => p.id)).toEqual(['reversa'])
    expect(advancedPacksForPlan(['a'], ['a'], packs)).toEqual([])
  })
  test('pack inteiro já instalado em parte (itens pulados no plano) continua avisando', () => {
    expect(advancedPacksForPlan(['a', 'b'], ['b'], packs).map((p) => p.id)).toEqual(['marcado'])
  })
})
