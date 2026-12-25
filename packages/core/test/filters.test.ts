// Filters, search and sort against the real catalog: the same rule as the site and the manager.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { OTHER_AIS, aiLabel } from '../src/ais.ts'
import { valueLabel } from '../src/filter-texts.ts'
import {
  UNKNOWN, FACETS, FIXED_VALUES, toggle, fromParams, distance, itemEntries, packEntries, notEnoughDisk, filterEntries, emptyFilter, activeFilterCount,
  toParams, scoreSearch, hasFilterInUrl, facetValues, bestPacks, SYNONYM_SCORE, PACK_SYNONYM_SCORE, type Entry, type Filter, type SearchFields,
} from '../src/filters.ts'
import type { Catalog } from '../src/types.ts'

const CATALOG = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as Catalog
const ITEMS = itemEntries(CATALOG)
const PACKS = packEntries(CATALOG, ITEMS)
const NOW = Date.parse(CATALOG.updatedAt || '2026-11-09')
const ctx = { now: NOW, starThreshold: CATALOG.starThreshold }
const one = (id: string) => ITEMS.find((e) => e.id === id)!
const ids = (l: readonly Entry[]) => l.map((e) => e.id)
const withChange = (change: Partial<Filter>): Filter => ({ ...emptyFilter(), newProjects: true, ...change })

describe('attributes of each item', () => {
  it('come from the data: AI, use, network, access, GPU and size', () => {
    const fd = one('frontend-design').attrs
    expect(fd.target).toEqual(['claude-code', 'claude-app'])
    expect(fd.network).toEqual(['online'])
    expect(fd.access).toEqual(['claude'])
    expect(fd.gpu).toEqual(['none'])
    expect(fd.use).toContain('web')
    expect(fd.sizeMb).toBeGreaterThan(0)

    const supa = one('supabase-mcp').attrs
    expect(supa.target).toEqual(expect.arrayContaining(['claude-code', 'cursor', 'codex', 'chatgpt']))
    expect(supa.use).toContain('data')
    expect(supa.access).toEqual(['account'])

    const ollama = one('ollama').attrs
    expect(ollama.target).toEqual(['other'])
    expect(ollama.use).toContain('local')
    expect(ollama.network).toEqual(['offline'])
    expect(ollama.access).toEqual(['free'])
    // Program that downloads models: the real size is not the repository's, so it stays without a value.
    expect(ollama.size).toEqual([UNKNOWN])

    expect(one('fooocus').attrs.sizeMb).toBe(40 * 1024)
    expect(one('fooocus').attrs.size).toEqual(['over1g'])
    expect(one('wan22').attrs.gpu).toEqual(expect.arrayContaining(['nvidia']))
    expect(one('wan22').attrs.gpu).not.toContain('amd')
    expect(one('ghidra').attrs.use).toContain('security')
    expect(one('x64dbg').attrs.use).toContain('security')
    expect(one('chrome-devtools').attrs.use).not.toContain('security')
    expect(one('ida-mcp').attrs.access).toEqual(['paid'])
    expect(one('frontend-design').attrs.media).toEqual(expect.arrayContaining(['video', 'video-pt', 'video-en']))
  })

  it('what the catalog does not say stays "não informado", never made up', () => {
    const noLicense = ITEMS.find((e) => !CATALOG.items.find((m) => m.id === e.id)!.gh.license)!
    expect(noLicense.attrs.license).toEqual([UNKNOWN])
    // Program without models and without Claude: cannot know whether it needs internet or an account.
    expect(one('godot').attrs.network).toEqual([UNKNOWN])
    expect(one('godot').attrs.access).toEqual([UNKNOWN])
    // No ChatGPT without a remote server or an explicit target in the data.
    const remote = CATALOG.items.filter((m) => /--transport http /.test((m.i.c || []).join('\n')) || (m as { targets?: string[] }).targets?.includes('chatgpt')).map((m) => m.id)
    expect(ITEMS.filter((e) => e.attrs.target.includes('chatgpt')).map((e) => e.id)).toEqual(remote)
    expect(remote).toEqual(expect.arrayContaining(['supabase-mcp', 'codex-cli', 'microsoft-learn']))
  })

  it('every AI of the list is a filter value: a connector counts for all but the SSE one in the three AIs without SSE, a skill where there is an install recipe, a plugin only where the catalog says so', () => {
    const withKind = (kind: string) => ITEMS.filter((e) => e.attrs.kind.includes(kind))
    for (const id of OTHER_AIS) {
      expect(FIXED_VALUES.target).toContain(id)
      expect(valueLabel('target', id, 'en')).toBe(aiLabel(id))
      // The only connector of the catalog on the old SSE transport: Codex, Antigravity and OpenCode have no recipe for it.
      const noSse = ['codex', 'antigravity', 'opencode'].includes(id)
      for (const e of withKind('mcp')) expect(e.attrs.target.includes(id), `${e.id} ${id}`).toBe(!(noSse && e.id === 'burp-mcp'))
      for (const e of [...withKind('plugin'), ...withKind('mod')]) expect(e.attrs.target.includes(id), e.id).toBe(((CATALOG.items.find((m) => m.id === e.id) as { targets?: string[] }).targets ?? []).includes(id))
    }
    expect(withKind('skill').filter((e) => e.attrs.target.includes('codex')).length).toBeGreaterThan(5)
  })

  it('pack: adds up what it has, intersects where it runs, takes the worst security level', () => {
    const rev = PACKS.find((p) => p.id === 'reversa-pc')!.attrs
    expect(rev.use).toContain('security')
    const items = CATALOG.packs.find((p) => p.id === 'reversa-pc')!.mods.map(one)
    expect(rev.os).toEqual(['win', 'mac', 'linux'].filter((o) => items.every((e) => e.attrs.os.includes(o))))
    expect(rev.stars).toBe(items.reduce((n, e) => n + e.attrs.stars, 0))
    const local = PACKS.find((p) => p.id === 'ia-local')!.attrs
    expect(local.network).toEqual(['offline'])
  })
})

describe('search', () => {
  it('the name of an AI finds what works with it, alone or with another word (R24)', () => {
    const search = (q: string) => ids(filterEntries(ITEMS, withChange({ q }), ctx).list)
    const works = (id: string) => ITEMS.filter((e) => e.attrs.target.includes(id)).map((e) => e.id)
    for (const [q, id] of [['cursor', 'cursor'], ['Codex', 'codex'], ['vs code', 'vscode'], ['chatgpt', 'chatgpt']] as const) expect(search(q), q).toEqual(expect.arrayContaining(works(id)))
    expect(search('blender cursor')[0]).toBe('blender-mcp')
  })

  it('tolerates typos, accents and the beginning of the word', () => {
    const search = (q: string) => ids(filterEntries(ITEMS, withChange({ q }), ctx).list)
    expect(search('olama')[0]).toBe('ollama')
    expect(search('blendr')).toContain('blender')
    expect(search('superpowres')[0]).toBe('superpowers')
    expect(search('dublagem').length).toBeGreaterThan(3)
    expect(search('seguranca')).toEqual(search('segurança'))
    expect(search('godo')).toEqual(expect.arrayContaining(['godot', 'godot-mcp']))
    expect(search('zzqxj')).toEqual([])
  })
  it('a word the catalog knows is not a typo of another word (R7)', () => {
    const search = (q: string) => ids(filterEntries(ITEMS, withChange({ q }), ctx).list)
    const has = (id: string, start: RegExp) => { const f = one(id).search; return [...f.name, ...f.tags, ...f.text].some((w) => start.test(w)) }
    // "voice" is one letter away from "voce", which is in almost every Portuguese text.
    for (const id of search('voice')) expect(has(id, /voic(?:e|$)/), id).toBe(true)
    expect(search('voice')).not.toContain('spec-kit')
    // Without its last letter it is still the same word: a plural finds the singular.
    const entry = (id: string, ...text: string[]) => ({ ...one('ollama'), id, search: { name: [], tags: [], text } }) as Entry
    const list = [entry('plural', 'jogos'), entry('singular', 'jogo'), entry('other', 'jogar', 'fogos')]
    expect(ids(filterEntries(list, withChange({ q: 'jogos' }), ctx).list).sort()).toEqual(['plural', 'singular'])
    // An unknown word keeps the tolerance.
    expect(ids(filterEntries(list, withChange({ q: 'jogis' }), ctx).list)).toContain('plural')
  })
  it('searches the name, the description and the tags, and the name weighs more', () => {
    expect(scoreSearch(one('ollama').search, 'ollama')).toBeGreaterThan(scoreSearch(one('open-webui').search, 'ollama'))
    expect(ids(filterEntries(ITEMS, withChange({ q: 'transcribe' }), ctx).list)).toContain('whisper')
    expect(ids(filterEntries(ITEMS, withChange({ q: 'Python' }), ctx).list).length).toBeGreaterThan(10)
    expect(distance('blendr', 'blender')).toBe(1)
    expect(distance('ab', 'ba')).toBe(1)
  })
})

describe('synonyms in the search (R21)', () => {
  const search = (q: string) => ids(filterEntries(ITEMS, withChange({ q }), ctx).list)
  const fields = (x: Partial<SearchFields>): SearchFields => ({ name: [], tags: [], text: [], ...x })

  it('a word that points to a category lets its items in: "react" finds frontend-design', () => {
    expect(scoreSearch(one('frontend-design').search, 'react')).toBe(SYNONYM_SCORE)
    expect(search('react')).toContain('frontend-design')
    expect(search('front-end')).toContain('frontend-design')
    expect(search('next.js')).toContain('frontend-design')
    // Every word must still match: a synonym does not make an unrelated second word pass.
    expect(search('react zzqxj')).toEqual([])
  })

  it('a real match, even a weak one in the text, ranks above a match only through a synonym', () => {
    expect(scoreSearch(fields({ name: ['react'], cats: [['games']] }), 'react')).toBe(3)
    expect(scoreSearch(fields({ text: ['reacts'], cats: [['games']] }), 'react')).toBeGreaterThan(scoreSearch(fields({ cats: [['sites']] }), 'react'))
    const list = search('react')
    const literal = list.find((id) => scoreSearch(one(id).search, 'react') > SYNONYM_SCORE)!
    expect(literal).toBeTruthy()
    expect(list.indexOf(literal)).toBeLessThan(list.indexOf('frontend-design'))
  })

  it('a stop word, a one-letter word and a word that is in no table point to nothing', () => {
    for (const q of ['para', 'como', 'a', 'zzqxj']) expect(scoreSearch(fields({ cats: [['sites', 'design', 'code']] }), q), q).toBe(0)
    // "ui" is a whole word in the table: it does not pull "uivo".
    expect(scoreSearch(fields({ cats: [['design']] }), 'ui')).toBe(SYNONYM_SCORE)
    expect(scoreSearch(fields({ cats: [['design']] }), 'uivo')).toBe(0)
  })

  it('a pack takes the share of its items and its theme, weighed like a tag', () => {
    expect(scoreSearch(fields({ cats: [['sites'], ['design']], theme: 'design' }), 'react')).toBe(PACK_SYNONYM_SCORE)
    expect(scoreSearch(fields({ cats: [['sites'], ['games']], theme: 'reverse' }), 'react')).toBe(PACK_SYNONYM_SCORE / 4)
    // Under half of the items and another theme: the word does not pass.
    expect(scoreSearch(fields({ cats: [['sites'], ['games'], ['games']], theme: 'games' }), 'react')).toBe(0)
  })
})

describe('best packs for a search (R22)', () => {
  it('"react" puts "Sites com cara de agência" first; at most 3, best first', () => {
    const best = bestPacks(PACKS, 'react')
    expect(best[0]?.id).toBe('agencia')
    expect(best.length).toBeLessThanOrEqual(3)
    const points = best.map((e) => scoreSearch(e.search, 'react'))
    expect(points).toEqual([...points].sort((a, b) => b - a))
    expect(bestPacks(PACKS, 'react', 1).map((e) => e.id)).toEqual(['agencia'])
  })

  it('a pack name or an item in it is found too; no search or no match, no pack', () => {
    expect(bestPacks(PACKS, 'roblox')[0]?.id).toBe('jogos-roblox')
    expect(ids(bestPacks(PACKS, 'supabase'))).toContain('app-banco')
    expect(bestPacks(PACKS, '')).toEqual([])
    expect(bestPacks(PACKS, '   ')).toEqual([])
    expect(bestPacks(PACKS, 'zzqxj')).toEqual([])
  })
})

describe('filter and counts', () => {
  it('values of the same group add up; different groups intersect', () => {
    const skills = filterEntries(ITEMS, withChange({ f: { kind: ['skill'] } }), ctx).list
    const skillsAndPlugins = filterEntries(ITEMS, withChange({ f: { kind: ['skill', 'plugin'] } }), ctx).list
    expect(skillsAndPlugins.length).toBeGreaterThan(skills.length)
    const games = filterEntries(ITEMS, withChange({ f: { kind: ['skill'], use: ['games'] } }), ctx).list
    expect(games.every((e) => e.attrs.kind.includes('skill') && e.attrs.use.includes('games'))).toBe(true)
  })
  it('the count of each value is what shows up when only it is checked, keeping the other groups', () => {
    const f = withChange({ f: { kind: ['skill'], os: ['win'] } })
    const r = filterEntries(ITEMS, f, ctx)
    for (const kind of ['skill', 'plugin', 'mcp']) {
      const checked = filterEntries(ITEMS, { ...f, f: { ...f.f, kind: [kind] } }, ctx).list.length
      expect(r.counts.f.kind[kind], kind).toBe(checked)
    }
    for (const osOnly of ['win', 'mac', 'linux']) expect(r.counts.f.os[osOnly], osOnly).toBe(filterEntries(ITEMS, { ...f, f: { ...f.f, os: [osOnly] } }, ctx).list.length)
    expect(r.counts.days[0]).toBe(r.list.length)
  })
  it('stars from/to, recently updated, support and the hidden new ones', () => {
    const r = filterEntries(ITEMS, withChange({ minStars: 1000, maxStars: 20000 }), ctx).list
    expect(r.every((e) => e.attrs.stars >= 1000 && e.attrs.stars <= 20000)).toBe(true)
    const week = filterEntries(ITEMS, withChange({ days: 7 }), ctx).list
    expect(week.every((e) => NOW - e.attrs.push <= 7 * 864e5)).toBe(true)
    const defaults = filterEntries(ITEMS, { ...emptyFilter() }, ctx)
    expect(defaults.list.every((e) => e.attrs.stars >= CATALOG.starThreshold)).toBe(true)
    expect(defaults.list.length + defaults.counts.newProjects).toBe(ITEMS.length)
  })
  it('fits on the PC and status on the computer come from the context', () => {
    const doesNotFit = (id: string) => id === 'wan22'
    const r = filterEntries(ITEMS, withChange({ fits: true }), { ...ctx, doesNotFit })
    expect(ids(r.list)).not.toContain('wan22')
    expect(r.counts.fits).toBe(ITEMS.length - 1)
    const status = (id: string) => (id === 'ollama' ? 'update' : id === 'superpowers' ? 'installed' : null)
    expect(ids(filterEntries(ITEMS, withChange({ f: { status: ['update'] } }), { ...ctx, status }).list)).toEqual(['ollama'])
    expect(ids(filterEntries(ITEMS, withChange({ f: { status: ['installed'] } }), { ...ctx, status }).list).sort()).toEqual(['ollama', 'superpowers'])
    expect(filterEntries(ITEMS, withChange({ f: { status: ['not-installed'] } }), { ...ctx, status }).list).toHaveLength(ITEMS.length - 2)
    const packs = filterEntries(PACKS, withChange({ fits: true }), { ...ctx, doesNotFit })
    expect(packs.list.every((p) => !p.items.includes('wan22'))).toBe(true)
  })
  it('not enough disk only when the size and the free space are known', () => {
    expect(notEnoughDisk(one('fooocus').attrs, 20)).toBe(true)
    expect(notEnoughDisk(one('fooocus').attrs, 80)).toBe(false)
    expect(notEnoughDisk(one('fooocus').attrs, null)).toBe(false)
    expect(notEnoughDisk(one('ollama').attrs, 1)).toBe(false)
  })
})

describe('sort order', () => {
  it('relevance, stars, updated, size and name', () => {
    const list = (order: Filter['order'], q = '') => filterEntries(ITEMS, withChange({ order, q }), { ...ctx, lang: 'en' }).list
    const stars = list('stars')
    expect(stars.every((e, i) => !i || stars[i - 1]!.attrs.stars >= e.attrs.stars)).toBe(true)
    const size = list('size').filter((e) => e.attrs.sizeMb != null)
    expect(size.every((e, i) => !i || size[i - 1]!.attrs.sizeMb! <= e.attrs.sizeMb!)).toBe(true)
    expect(list('size').at(-1)!.attrs.sizeMb).toBeNull()
    const upd = list('updated')
    expect(upd.every((e, i) => !i || upd[i - 1]!.attrs.push >= e.attrs.push)).toBe(true)
    const names = list('name').map((e) => e.nameEn)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
    expect(list('relevance', 'godot')[0]!.id).toMatch(/^godot/)
  })
  it('trending: the biggest weekly gain first, unknown at the end, ties by stars; a pack sums its items (R4, R16)', () => {
    const gains: Record<string, number> = { ollama: 40, blender: 300, godot: -2, whisper: 0 }
    const catalog = { ...CATALOG, items: CATALOG.items.map((m) => ({ ...m, trending: gains[m.id] })) } as Catalog
    const items = itemEntries(catalog)
    const sorted = filterEntries(items, withChange({ order: 'trending' }), ctx).list
    expect(ids(sorted).slice(0, 4)).toEqual(['blender', 'ollama', 'whisper', 'godot'])
    const unknown = sorted.slice(4)
    expect(unknown.every((e) => e.attrs.trending === null)).toBe(true)
    expect(unknown.every((e, i) => !i || unknown[i - 1]!.attrs.stars >= e.attrs.stars)).toBe(true)
    const packs = packEntries(catalog, items)
    const withOllama = packs.find((p) => p.items.includes('ollama') && !p.items.some((id) => id !== 'ollama' && id in gains))!
    expect(withOllama.attrs.trending).toBe(40)
    expect(packs.find((p) => !p.items.some((id) => id in gains))!.attrs.trending).toBeNull()
    expect(fromParams(new URLSearchParams('order=trending')).order).toBe('trending')
  })
})

describe('ChatGPT chosen (R25)', () => {
  const order = (f: Partial<Filter>) => filterEntries(ITEMS, withChange(f), ctx).list
  it('what goes inside the chat comes first, by stars, then the programs that work next to it', () => {
    const list = order({ f: { target: ['chatgpt'] } })
    const hosted = list.filter((e) => e.attrs.hosted)
    expect(hosted.length).toBeGreaterThan(3)
    expect(list.slice(0, hosted.length)).toEqual(hosted)
    expect(ids(list).indexOf('figma-mcp')).toBeLessThan(ids(list).indexOf('codex-cli'))
    for (const part of [hosted, list.slice(hosted.length)]) expect(part.every((e, i) => !i || part[i - 1]!.attrs.stars >= e.attrs.stars)).toBe(true)
  })
  it('another order, another AI and no AI stay as they were', () => {
    const byStars = (l: Entry[]) => l.every((e, i) => !i || l[i - 1]!.attrs.stars >= e.attrs.stars)
    for (const f of [{ order: 'stars', f: { target: ['chatgpt'] } }, { f: { target: ['cursor'] } }, {}] as Partial<Filter>[]) expect(byStars(order(f))).toBe(true)
  })
})

describe('address', () => {
  it('round-trips through the URL, without losing the other parameters', () => {
    let f = withChange({ q: 'voz', minStars: 500, days: 30, fits: true, order: 'size' })
    f = toggle(toggle(toggle(f, 'kind', 'app'), 'os', 'win'), 'license', 'MIT')
    const p = toParams(f, new URLSearchParams('lang=en&item=ollama'))
    expect(p.get('lang')).toBe('en')
    expect(p.get('item')).toBe('ollama')
    expect(hasFilterInUrl(p)).toBe(true)
    expect(fromParams(p)).toEqual(f)
    expect(activeFilterCount(f)).toBe(7)
    expect(toggle(f, 'kind', 'app').f.kind).toBeUndefined()
    expect(toParams(emptyFilter()).toString()).toBe('')
  })
  it('an unknown or malformed value is left out', () => {
    const f = fromParams(new URLSearchParams('ai=cursor,nada&os=win,<script>&min-stars=-5&order=xyz&gpu=amd'))
    expect(f.f.target).toEqual(['cursor'])
    expect(f.f.os).toEqual(['win'])
    expect(f.f.gpu).toEqual(['amd'])
    expect(f.minStars).toBe(0)
    expect(f.order).toBe('relevance')
  })
})

describe('values of each group', () => {
  it('fixed ones in order, and license and language by the most common, with "não informado" at the end', () => {
    expect(facetValues('os', ITEMS)).toEqual(['win', 'mac', 'linux'])
    const license = facetValues('license', ITEMS)
    expect(license[0]).toBe('MIT')
    expect(license.at(-1)).toBe(UNKNOWN)
    expect(facetValues('language', ITEMS)).toContain('Python')
    expect(facetValues('kind', ITEMS, CATALOG)).toEqual(expect.arrayContaining(Object.keys(CATALOG.kinds)))
    for (const k of FACETS) expect(Array.isArray(facetValues(k, ITEMS, CATALOG)), k).toBe(true)
  })
  it('fast: the whole catalog, with search and counts, in a few milliseconds', () => {
    // The best of 10 rounds: the machine busy with other things does not break the test.
    let best = Infinity
    for (let i = 0; i < 10; i++) {
      const t = performance.now()
      filterEntries(ITEMS, withChange({ q: 'blendr videos dublagm', f: { os: ['win'] } }), ctx)
      best = Math.min(best, performance.now() - t)
    }
    expect(best).toBeLessThan(30)
  })
})

describe('filter names', () => {
  it('every group and every fixed value has Portuguese and English different from the code', async () => {
    const { groupLabel, valueLabel, orderLabel, daysLabel } = await import('../src/filter-texts.ts')
    const { FIXED_VALUES, SORT_ORDERS, DAY_STEPS } = await import('../src/filters.ts')
    for (const k of FACETS) expect([groupLabel(k, 'pt'), groupLabel(k, 'en')].every(Boolean), k).toBe(true)
    for (const [k, vs] of Object.entries(FIXED_VALUES)) for (const v of vs!) {
      const pt = valueLabel(k as never, v, 'pt')
      const en = valueLabel(k as never, v, 'en')
      expect(pt && en && (pt !== v || ['win', 'mac', 'linux', 'cursor', 'codex', 'nvidia', 'amd', 'intel'].includes(v)), `${k}.${v}`).toBeTruthy()
    }
    for (const o of SORT_ORDERS) expect(orderLabel(o, 'en')).not.toBe(orderLabel(o, 'pt'))
    expect(valueLabel('license', 'MIT', 'en')).toBe('MIT')
    expect(valueLabel('language', UNKNOWN, 'en')).toBe('Not stated')
    expect(DAY_STEPS.map((d) => daysLabel(d, 'pt'))).toContain('Últimos 30 dias')
  })
})

describe('the label next to the seal (security-phase-2 R13)', () => {
  const COMMIT = 'b5b01ac4f889a1d2c3e4f5a6b7c8d9e0f1a2b3c4'
  const checks = (conteudo: boolean | null) => [{ id: 'origem', ok: true }, { id: 'conteudo', ok: conteudo }]
  const item = (i: Record<string, unknown>, security: Record<string, unknown> | null) =>
    ({ id: 'x', repo: 'Dono/Projeto', i, ...(security ? { security: { level: 'ok', checks: checks(true), findings: [], ...security } } : {}) }) as never
  const skilldir = { t: 'skilldir', url: 'https://github.com/Dono/Projeto', dir: 'projeto' }

  it('the first that fits applies: blocked, risk, not-analyzed, pinned, analyzed', async () => {
    const { securityLabel, SECURITY_LABELS } = await import('../src/filters.ts')
    expect(SECURITY_LABELS).toEqual(['blocked', 'risk', 'not-analyzed', 'pinned', 'analyzed'])
    expect(securityLabel(item(skilldir, { level: 'risk', commit: COMMIT, reviewed: { blocked: true } }))).toBe('blocked')
    expect(securityLabel(item(skilldir, { level: 'risk', commit: COMMIT }))).toBe('risk')
    // The curation level wins, as in the seal.
    expect(securityLabel(item(skilldir, { level: 'ok', commit: COMMIT, reviewed: { level: 'risk' } }))).toBe('risk')
    expect(securityLabel(item(skilldir, { level: 'risk', reviewed: { level: 'warning' }, commit: COMMIT }))).toBe('pinned')
    expect(securityLabel(item(skilldir, { checks: checks(null), commit: COMMIT }))).toBe('not-analyzed')
    expect(securityLabel(item(skilldir, { commit: COMMIT }))).toBe('pinned')
    expect(securityLabel(item(skilldir, {}))).toBe('analyzed')
    expect(securityLabel(item(skilldir, null))).toBeNull()
    expect(securityLabel(item(skilldir, { reading: { coverage: 'none' }, commit: COMMIT }))).toBe('not-analyzed')
    // A `blocked` that is not exactly true does not count.
    expect(securityLabel(item(skilldir, { commit: COMMIT, reviewed: { blocked: 'sim' } }))).toBe('pinned')
  })

  it('what a seal says: a good level never shows for code nobody read; warning and risk stay beside it', async () => {
    const { codeNotRead, sealMarks } = await import('../src/filters.ts')
    for (const unread of [{ checks: checks(null) }, { reading: { coverage: 'none' } }]) {
      expect(codeNotRead(item(skilldir, unread))).toBe(true)
      expect(sealMarks(item(skilldir, unread), 'ok')).toEqual(['not-analyzed'])
      expect(sealMarks(item(skilldir, unread), 'warning')).toEqual(['warning', 'not-analyzed'])
      expect(sealMarks(item(skilldir, unread), 'risk')).toEqual(['risk', 'not-analyzed'])
    }
    expect(codeNotRead(item(skilldir, { reading: { coverage: 'partial' } }))).toBe(false)
    expect(sealMarks(item(skilldir, {}), 'ok')).toEqual(['ok'])
    // Without an analysis there is no seal at all.
    expect(codeNotRead(item(skilldir, null))).toBe(false)
    expect(sealMarks(item(skilldir, null), '')).toEqual([])
  })

  it('fixado by exact versions: some line brings a fixed version, none the newest, and the program does not change later', async () => {
    const { securityLabel } = await import('../src/filters.ts')
    const cmd = (...c: string[]) => item({ t: 'cmd', c }, {})
    expect(securityLabel(cmd('claude mcp add --scope user pw -- npx -y @playwright/mcp@0.0.41'))).toBe('pinned')
    expect(securityLabel(cmd('uvx serena@0.1.4 start'))).toBe('pinned')
    expect(securityLabel(cmd('npx -y skills@1.2.0 add dono/projeto -g'))).toBe('analyzed')
    expect(securityLabel(cmd(`npx -y skills@1.2.0 add dono/projeto#${COMMIT} -g`))).toBe('pinned')
    expect(securityLabel(cmd('npm install -g foo@1.0.0', 'foo setup'))).toBe('pinned')
    expect(securityLabel(cmd('npm install -g foo'))).toBe('analyzed')
    // Nothing is downloaded, so nothing is fixed either.
    expect(securityLabel(cmd('claude mcp add --transport http x https://x.dev/mcp'))).toBe('analyzed')
    for (const later of [{ selfUpdate: 1 }, { unpinnedNote: 1 }]) expect(securityLabel({ ...(cmd('npm install -g foo@1.0.0') as object), ...later } as never)).toBe('analyzed')
    expect(securityLabel(cmd('npx -y foo@1.0.0', 'claude plugin install bar@mkt'))).toBe('analyzed')
    expect(securityLabel(cmd('npx -y foo@latest'))).toBe('analyzed')
    expect(securityLabel(item({ t: 'pip', dir: 'x', pkgs: 'kokoro' }, {}))).toBe('analyzed')
    // Another address than the scanned repository: the plan takes HEAD, so not fixado.
    expect(securityLabel(item({ ...skilldir, url: 'https://github.com/Outro/Projeto' }, { commit: COMMIT }))).toBe('analyzed')
    // A cloned repository with no released commit takes HEAD, even when its command runs an exact version.
    const repo = { t: 'repo', url: 'https://github.com/Dono/Projeto', dir: 'projeto', all: ['npx -y pnpm@12.23.0 install'] }
    expect(securityLabel(item(repo, {}))).toBe('analyzed')
    expect(securityLabel(item(repo, { commit: COMMIT }))).toBe('pinned')
  })

  it('commitPinned false: security.commit does not count, exact versions still do (the site scripts take HEAD until R18)', async () => {
    const { securityLabel } = await import('../src/filters.ts')
    expect(securityLabel(item(skilldir, { commit: COMMIT }), { commitPinned: false })).toBe('analyzed')
    expect(securityLabel(item(skilldir, { commit: COMMIT }), { commitPinned: true })).toBe('pinned')
    expect(securityLabel(item({ t: 'cmd', c: ['uvx serena@0.1.4 start'] }, {}), { commitPinned: false })).toBe('pinned')
    expect(securityLabel(item(skilldir, { commit: COMMIT, reviewed: { blocked: true } }), { commitPinned: false })).toBe('blocked')
  })

  it('isBlockedItem and blockedNote: only bloqueado exactly true, with the curation note in each language', async () => {
    const { isBlockedItem, blockedNote } = await import('../src/filters.ts')
    const blocked = item(skilldir, { reviewed: { blocked: true, note: ' motivo ', noteEn: 'reason' } })
    expect(isBlockedItem(blocked)).toBe(true)
    expect(blockedNote(blocked)).toBe('motivo')
    expect(blockedNote(blocked, 'en')).toBe('reason')
    // Without an English note, the Portuguese one; without a note, empty.
    expect(blockedNote(item(skilldir, { reviewed: { blocked: true, note: 'motivo' } }), 'en')).toBe('motivo')
    expect(blockedNote(item(skilldir, { reviewed: { blocked: true } }))).toBe('')
    for (const security of [{ reviewed: { blocked: 'sim', note: 'x' } }, { reviewed: { level: 'risk', note: 'x' } }, { reviewed: null }, {}, null]) {
      expect(isBlockedItem(item(skilldir, security))).toBe(false)
      expect(blockedNote(item(skilldir, security))).toBe('')
    }
    expect(isBlockedItem(null)).toBe(false)
  })
})