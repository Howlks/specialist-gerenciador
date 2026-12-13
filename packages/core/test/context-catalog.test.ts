// The catalog handed to specialist-context in the names the pinned library reads (docs/specs/planned/english-names.md R18).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { catalogLookup, defaultProfiles, isAdvancedItem } from 'specialist-context'
import { describe, expect, test } from 'vitest'
import { contextCatalog } from '../src/context-catalog.ts'
import type { Catalog } from '../src/types.ts'

describe('contextCatalog', () => {
  test('the library finds the items, the packs and the themes of the English catalog', () => {
    const catalog = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as Catalog
    const shaped = contextCatalog(catalog)!
    const first = catalog.items[0]!
    expect(catalogLookup(shaped)(first.id.toUpperCase())?.id).toBe(first.id)
    expect(shaped.pacotes.map((p) => [p.id, p.tema])).toEqual(catalog.packs.map((p) => [p.id, p.theme]))
    expect(defaultProfiles(shaped).some((p) => (p.catalogItems ?? []).length > 0)).toBe(true)
  })

  test('the library sees the English advanced-use mark of items and packs (R20)', () => {
    const catalog = { items: [{ id: 'a', advanced: 1 }, { id: 'b' }, { id: 'c' }], packs: [{ id: 'p', mods: ['b'], advanced: 1 }, { id: 'q', mods: ['c'] }] }
    const shaped = contextCatalog(catalog)!
    expect(['a', 'b', 'c'].map((id) => isAdvancedItem(shaped.itens.find((m) => m.id === id), shaped.pacotes))).toEqual([true, true, false])
  })

  test('the English catalog itself is not changed, and null passes through', () => {
    const catalog = { items: [{ id: 'a' }], packs: [{ id: 'p', mods: ['a'], theme: 'dev' }], themes: { dev: 'Dev' } }
    const before = structuredClone(catalog)
    expect(contextCatalog(catalog)).toMatchObject({ itens: [{ id: 'a' }], pacotes: [{ id: 'p', tema: 'dev' }], temas: { dev: 'Dev' } })
    expect(catalog).toEqual(before)
    expect(contextCatalog(null)).toBeNull()
    expect(contextCatalog(undefined)).toBeUndefined()
  })
})
