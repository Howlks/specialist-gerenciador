// Reference setups in the core (docs/specs/core/reference-setups.md R1 to R7): reading a pack, the build checks, the
// catalog check of a downloaded file and the pack search.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { validateCatalog } from '../src/catalog.ts'
import { bestPacks, itemEntries, packEntries } from '../src/filters.ts'
import { REFERENCE_THEME, daysSince, isStale, referenceOfPack, referenceProblems, referenceThemeProblems, sourceHost, staleSources } from '../src/reference-setup.ts'
import type { Catalog } from '../src/types.ts'

const CATALOG = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as Catalog
const SUMMARY = 'Resumo da curadoria, com as palavras dela, de um setup público conferido.'
const SUMMARY_EN = 'Curation summary, in its own words, of a public setup that was checked.'
const pack = (over: Record<string, unknown> = {}) => ({
  id: 'ref-test',
  name: 'Teste',
  goal: 'Objetivo',
  tema: REFERENCE_THEME,
  mods: ['context7', 'chrome-devtools'],
  source: { author: 'Ada Lovelace', url: 'https://example.com/post', title: 'My setup', checked: '2026-10-01' },
  summary: SUMMARY,
  missing: ['Some tool'],
  en: { name: 'Test', summary: SUMMARY_EN },
  ...over,
})
const TODAY = '2026-12-12'

describe('referenceOfPack (R6)', () => {
  it('null for a pack without a source, or with a source it cannot show', () => {
    expect(referenceOfPack({ id: 'x', name: 'x', mods: ['a'] }, 'pt', TODAY)).toBeNull()
    expect(referenceOfPack(pack({ source: 'https://example.com' }), 'pt', TODAY)).toBeNull()
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'http://example.com', checked: '2026-06-01' } }), 'pt', TODAY)).toBeNull()
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'javascript:alert(1)', checked: '2026-06-01' } }), 'pt', TODAY)).toBeNull()
    expect(referenceOfPack(pack({ source: { author: '', url: 'https://example.com', checked: '2026-06-01' } }), 'pt', TODAY)).toBeNull()
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'https://example.com', checked: '2026-02-30' } }), 'pt', TODAY)).toBeNull()
  })

  it('the summary in the language, falling back to Portuguese; title or host', () => {
    const pt = referenceOfPack(pack(), 'pt', TODAY)!
    expect(pt).toMatchObject({ author: 'Ada Lovelace', url: 'https://example.com/post', title: 'My setup', host: 'example.com', checked: '2026-10-01', summary: SUMMARY, missing: ['Some tool'] })
    expect(referenceOfPack(pack(), 'en', TODAY)!.summary).toBe(SUMMARY_EN)
    expect(referenceOfPack(pack({ en: {} }), 'en', TODAY)!.summary).toBe(SUMMARY)
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'https://www.Example.org/x', checked: '2026-06-01' } }), 'pt', TODAY)).toMatchObject({ title: null, host: 'www.example.org' })
  })

  it('control characters become a space', () => {
    const r = referenceOfPack(pack({ source: { author: 'Ada\u001b[31mRed', url: 'https://example.com', title: 'T\u0007x', checked: '2026-06-01' }, summary: 'a\nb', missing: ['x\u009by'] }), 'pt', TODAY)!
    expect(r.author).toBe('Ada [31mRed')
    expect(r.title).toBe('T x')
    expect(r.summary).toBe('a b')
    expect(r.missing).toEqual(['x y'])
  })

  it('stale after 180 days: day 180 is fresh, day 181 is stale', () => {
    expect(daysSince('2026-06-15', TODAY)).toBe(180)
    expect(isStale('2026-06-15', TODAY)).toBe(false)
    expect(isStale('2026-06-14', TODAY)).toBe(true)
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'https://example.com', checked: '2026-06-14' } }), 'pt', TODAY)!.stale).toBe(true)
    expect(referenceOfPack(pack({ source: { author: 'A', url: 'https://example.com', checked: '2026-06-15' } }), 'pt', new Date('2026-12-12T23:00:00Z'))!.stale).toBe(false)
    expect(staleSources([pack({ id: 'old', source: { author: 'A', url: 'https://e.com', checked: '2026-01-01' } }), pack()], TODAY)).toEqual([{ id: 'old', checked: '2026-01-01' }])
  })
})

describe('the source link (R2)', () => {
  it('only https, no user, a host with a dot that is not an IP nor localhost, up to 300 characters, no space', () => {
    expect(sourceHost('https://github.com/a/b')).toBe('github.com')
    for (const bad of ['http://example.com', 'https://user:pw@example.com', 'https://user@example.com', 'https://127.0.0.1/x', 'https://[::1]/', 'https://localhost/x', 'https://intranet/x', 'https://a.localhost/', 'https://example.com/a b', `https://example.com/${'a'.repeat(300)}`, 'ftp://example.com', 'javascript:alert(1)', 42])
      expect(sourceHost(bad), String(bad)).toBeNull()
  })
})

describe('referenceProblems, the build check (R1 to R3)', () => {
  const problems = (over: Record<string, unknown>) => referenceProblems(pack(over), 'pack ref-test', TODAY)
  it('a correct reference setup passes', () => {
    expect(problems({})).toEqual([])
  })
  it('each wrong field gives a line', () => {
    expect(problems({ source: { author: 'A', url: 'http://example.com', checked: '2026-06-01' } }).join()).toMatch(/source\.url/)
    expect(problems({ source: { author: 'A', url: 'https://u@example.com', checked: '2026-06-01' } }).join()).toMatch(/source\.url/)
    expect(problems({ source: { author: 'A', url: 'https://10.0.0.1', checked: '2026-06-01' } }).join()).toMatch(/source\.url/)
    expect(problems({ source: { author: 'A', url: 'https://nodot', checked: '2026-06-01' } }).join()).toMatch(/source\.url/)
    expect(problems({ source: { author: 'A', url: 'https://example.com', checked: '2026-06-01', extra: 1 } }).join()).toMatch(/source\.extra/)
    expect(problems({ source: { author: 'A', url: 'https://example.com', checked: '2026-02-30' } }).join()).toMatch(/real date/)
    expect(problems({ source: { author: 'A', url: 'https://example.com', checked: '2026-12-13' } }).join()).toMatch(/after today/)
    expect(problems({ source: { author: 'x'.repeat(121), url: 'https://example.com', checked: '2026-06-01' } }).join()).toMatch(/source\.author/)
    expect(problems({ source: { author: 'A', url: 'https://example.com', title: 'x'.repeat(201), checked: '2026-06-01' } }).join()).toMatch(/source\.title/)
    expect(problems({ source: 'https://example.com' }).join()).toMatch(/must be an object/)
    expect(problems({ summary: 'curto' }).join()).toMatch(/"summary"/)
    expect(problems({ en: { name: 'Test' } }).join()).toMatch(/en\.summary/)
    expect(problems({ summary: `${SUMMARY} É o setup oficial.` }).join()).toMatch(/"oficial"/)
    expect(problems({ en: { summary: `${SUMMARY_EN} A safe pick.` } }).join()).toMatch(/"safe"/)
    expect(problems({ mods: ['context7'] }).join()).toMatch(/2 to 15/)
    expect(problems({ tema: 'dev' }).join()).toMatch(/"tema": "reference"/)
    expect(problems({ house: 1 }).join()).toMatch(/in-house/)
    expect(problems({ missing: Array.from({ length: 9 }, (_, i) => `tool ${i}`) }).join()).toMatch(/"missing"/)
    expect(problems({ missing: ['x'] }).join()).toMatch(/"missing"/)
  })
  it('without a source, summary, missing and the reference theme are refused', () => {
    const plain = { id: 'p', name: 'P', goal: 'G', tema: 'dev', mods: ['context7'] }
    expect(referenceProblems(plain, 'pack p', TODAY)).toEqual([])
    expect(referenceProblems({ ...plain, summary: SUMMARY }, 'pack p', TODAY).join()).toMatch(/only for a reference setup/)
    expect(referenceProblems({ ...plain, missing: ['x y'] }, 'pack p', TODAY).join()).toMatch(/only for a reference setup/)
    expect(referenceProblems({ ...plain, tema: REFERENCE_THEME }, 'pack p', TODAY).join()).toMatch(/only for a reference setup/)
  })
  it('the reference theme is the last one, in Portuguese and in English', () => {
    expect(referenceThemeProblems({ dev: 'P', reference: 'R' }, { dev: 'C', reference: 'R' })).toEqual([])
    expect(referenceThemeProblems({ dev: 'P' }, { dev: 'C' })).toEqual([])
    expect(referenceThemeProblems({ reference: 'R', dev: 'P' }, { dev: 'C', reference: 'R' })).toHaveLength(1)
    expect(referenceThemeProblems({ dev: 'P', reference: 'R' }, { dev: 'C' })).toHaveLength(1)
  })
})

describe('the core refuses a catalog whose source link is not https (R5)', () => {
  const withSource = (source: unknown) => ({ ...CATALOG, pacotes: [...CATALOG.pacotes, pack({ source })] })
  it('javascript:, http: or a text as the source rejects the catalog; the real catalog passes', () => {
    expect(validateCatalog(CATALOG)).toEqual([])
    for (const bad of [{ author: 'A', url: 'javascript:alert(1)', checked: '2026-06-01' }, { author: 'A', url: 'http://example.com', checked: '2026-06-01' }, 'https://example.com'])
      expect(validateCatalog(withSource(bad)).join(), JSON.stringify(bad)).toMatch(/source/)
    expect(validateCatalog(withSource({ author: 'A', url: 'https://example.com', checked: '2026-06-01' }))).toEqual([])
  })
})

describe('pack search (R7)', () => {
  const catalog = { ...CATALOG, pacotes: [...CATALOG.pacotes.filter((p) => !p.source), pack()] } as Catalog
  const packs = packEntries(catalog, itemEntries(catalog))
  it('finds the setup by its author with name weight and by curation summary', () => {
    expect(bestPacks(packs, 'Lovelace')[0]!.id).toBe('ref-test')
    expect(packs.find((p) => p.id === 'ref-test')!.search.name).toContain('lovelace')
    expect(bestPacks(packs, 'curadoria')[0]!.id).toBe('ref-test')
    expect(bestPacks(packs, 'curation')[0]!.id).toBe('ref-test')
  })
  it('a regular pack searches as before', () => {
    const regular = packs.find((p) => p.id === 'agencia')!
    const before = packEntries({ ...CATALOG, pacotes: CATALOG.pacotes.filter((p) => p.id === 'agencia') } as Catalog, itemEntries(CATALOG))[0]!
    expect(regular.search).toEqual(before.search)
  })
  it('the real catalog finds each reference setup by its author', () => {
    const real = packEntries(CATALOG, itemEntries(CATALOG))
    for (const p of CATALOG.pacotes.filter((x) => x.source)) expect(bestPacks(real, String(p.source!.author))[0]!.id).toBe(p.id)
  })
})
