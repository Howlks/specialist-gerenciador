// The catalog handed to specialist-context in the names the pinned library reads (docs/specs/planned/english-names.md R18, R22).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { analyzedCommit, buildSecurityReport, catalogLookup, defaultProfiles, isAdvancedItem, itemSeal, type ProjectEntry } from 'specialist-context'
import { describe, expect, test } from 'vitest'
import { contextCatalog, contextItem } from '../src/context-catalog.ts'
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

  test('the library reads the English seal: level, review, date, findings and commit (R22)', () => {
    const commit = 'a'.repeat(40)
    const catalog = {
      items: [
        { id: 'a', security: { level: 'risco', checkedAt: '2026-12-01', commit, findings: [{ id: 'x', level: 'risco' }, { id: 'y', level: 'info' }] } },
        { id: 'b', security: { level: 'risco', reviewed: { level: 'ok', note: 'n' } } },
        { id: 'c' },
      ],
      packs: [],
    }
    const shaped = contextCatalog(catalog)!
    const [a, b, c] = shaped.itens
    expect([itemSeal(a), itemSeal(b), itemSeal(c)]).toEqual(['risco', 'ok', 'none'])
    expect(analyzedCommit({ kind: 'skill', id: 'a', commit } as ProjectEntry, shaped)).toMatchObject({ state: 'match', analyzed: commit.slice(0, 7) })
    const report = buildSecurityReport({ date: '', version: '', catalogDate: null, catalog: shaped, items: [{ ai: 'claude', kind: 'skill', name: 'a', scope: 'user', catalogId: 'a' } as never], servers: [], hooks: null, home: '' })
    expect([...report.fromCatalog, ...report.atRisk][0]).toMatchObject({ seal: 'risco', checkedAt: '2026-12-01', findings: { risco: 1, info: 1 } })
    expect(itemSeal(contextItem(catalog.items[1]) as never)).toBe('ok')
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
