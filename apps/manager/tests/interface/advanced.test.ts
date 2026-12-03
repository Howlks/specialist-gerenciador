// Advanced use in the manager's plan: which packs ask for the warning.
import { describe, expect, test } from 'vitest'
import catalogJson from '@repo/catalog/catalog.json'
import type { Catalog, CatalogItem, Pack } from '../../src/shared/catalog'
import { advancedPacksForPlan, isAdvanced, isAdvancedItem } from '../../src/interface/src/lib/catalog'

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

describe('the pack mark and the item mark agree (install-plan R18)', () => {
  // The pack card counts only items with their own mark; an item is also advanced when it only exists in marked packs. Such an
  // item is never in an unmarked pack, so both ways give the same mark for every pack.
  const byOwnMark = (p: Pack, byId: Record<string, CatalogItem>) => isAdvanced(p) || p.mods.some((id) => isAdvanced(byId[id]))
  const byItemMark = (p: Pack, byId: Record<string, CatalogItem>, all: readonly Pack[]) => isAdvanced(p) || p.mods.some((id) => isAdvancedItem(byId[id], all))
  test('with an item only in a marked pack, one in a marked and an unmarked pack, and one with its own mark', () => {
    const item = (id: string, avancado?: number) => ({ id, ...(avancado ? { avancado } : {}) }) as unknown as CatalogItem
    const byId = Object.fromEntries(['a', 'b', 'r1', 'r2', 'solo', 'x'].map((id) => [id, item(id, id === 'x' ? 1 : undefined)]))
    const all = [...packs, pack('mista', ['r2', 'solo']), pack('propria', ['x', 'solo'])]
    expect(isAdvancedItem(byId.r1, all)).toBe(true)
    expect(isAdvancedItem(byId.r2, all)).toBe(false)
    for (const p of all) expect(byOwnMark(p, byId), p.id).toBe(byItemMark(p, byId, all))
  })
  test('on every pack of the real catalog', () => {
    const cat = catalogJson as unknown as Catalog
    const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
    for (const p of cat.pacotes) expect(byOwnMark(p, byId), p.id).toBe(byItemMark(p, byId, cat.pacotes))
  })
})
