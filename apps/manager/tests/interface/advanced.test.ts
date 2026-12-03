// Advanced use in the manager's plan: which packs ask for the warning.
import { describe, expect, test } from 'vitest'
import type { Pack } from '../../src/shared/catalog'
import { advancedPacksForPlan } from '../../src/interface/src/lib/catalog'

const pack = (id: string, mods: string[], avancado?: number): Pack => ({ id, name: id, goal: '', tema: 'x', mods, ...(avancado ? { avancado, risco: 'risco' } : {}) }) as Pack
const packs = [pack('comum', ['a', 'b']), pack('marcado', ['a', 'b'], 1), pack('reversa', ['r1', 'r2'], 1)]

describe('advanced use packs in the plan', () => {
  test('a marked pack requested whole warns, even without an item of its own', () => {
    expect(advancedPacksForPlan(['a', 'b'], ['a', 'b'], packs).map((p) => p.id)).toEqual(['marcado'])
  })
  test('an item that only exists in a marked pack warns on its own; part of a pack without an item of its own does not warn', () => {
    expect(advancedPacksForPlan(['r1'], ['r1'], packs).map((p) => p.id)).toEqual(['reversa'])
    expect(advancedPacksForPlan(['a'], ['a'], packs)).toEqual([])
  })
  test('a whole pack already partly installed (items skipped in the plan) keeps warning', () => {
    expect(advancedPacksForPlan(['a', 'b'], ['b'], packs).map((p) => p.id)).toEqual(['marcado'])
  })
})
