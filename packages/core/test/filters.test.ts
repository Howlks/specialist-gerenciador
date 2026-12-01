// Filters, search and sort against the real catalog: the same rule as the site and the manager.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  UNKNOWN, FACETS, toggle, fromParams, distance, itemEntries, packEntries, notEnoughDisk, filterEntries, emptyFilter, activeFilterCount,
  toParams, scoreSearch, hasFilterInUrl, facetValues, type Entry, type Filter,
} from '../src/filters.ts'
import type { Catalog } from '../src/types.ts'

const CATALOG = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as Catalog
const ITEMS = itemEntries(CATALOG)
const PACKS = packEntries(CATALOG, ITEMS)
const NOW = Date.parse(CATALOG.atualizadoEm || '2026-11-09')
const ctx = { agora: NOW, limiteEstrelas: CATALOG.limiteEstrelas }
const one = (id: string) => ITEMS.find((e) => e.id === id)!
const ids = (l: readonly Entry[]) => l.map((e) => e.id)
const withChange = (change: Partial<Filter>): Filter => ({ ...emptyFilter(), novos: true, ...change })

describe('attributes of each item', () => {
  it('come from the data: AI, use, network, access, GPU and size', () => {
    const fd = one('frontend-design').atr
    expect(fd.alvo).toEqual(['claude-code', 'claude-app'])
    expect(fd.rede).toEqual(['online'])
    expect(fd.acesso).toEqual(['claude'])
    expect(fd.gpu).toEqual(['nenhuma'])
    expect(fd.uso).toContain('web')
    expect(fd.tamanhoMb).toBeGreaterThan(0)

    const supa = one('supabase-mcp').atr
    expect(supa.alvo).toEqual(expect.arrayContaining(['claude-code', 'cursor', 'codex', 'chatgpt']))
    expect(supa.uso).toContain('dados')
    expect(supa.acesso).toEqual(['conta'])

    const ollama = one('ollama').atr
    expect(ollama.alvo).toEqual(['outra'])
    expect(ollama.uso).toContain('local')
    expect(ollama.rede).toEqual(['offline'])
    expect(ollama.acesso).toEqual(['livre'])
    // Program that downloads models: the real size is not the repository's, so it stays without a value.
    expect(ollama.tamanho).toEqual([UNKNOWN])

    expect(one('fooocus').atr.tamanhoMb).toBe(40 * 1024)
    expect(one('fooocus').atr.tamanho).toEqual(['mais1g'])
    expect(one('wan22').atr.gpu).toEqual(expect.arrayContaining(['nvidia']))
    expect(one('wan22').atr.gpu).not.toContain('amd')
    expect(one('ghidra').atr.uso).toContain('seguranca')
    expect(one('x64dbg').atr.uso).toContain('seguranca')
    expect(one('chrome-devtools').atr.uso).not.toContain('seguranca')
    expect(one('ida-mcp').atr.acesso).toEqual(['pago'])
    expect(one('frontend-design').atr.midia).toEqual(expect.arrayContaining(['video', 'video-pt', 'video-en']))
  })

  it('what the catalog does not say stays "não informado", never made up', () => {
    const noLicense = ITEMS.find((e) => !CATALOG.itens.find((m) => m.id === e.id)!.gh.licenca)!
    expect(noLicense.atr.licenca).toEqual([UNKNOWN])
    // Program without models and without Claude: cannot know whether it needs internet or an account.
    expect(one('godot').atr.rede).toEqual([UNKNOWN])
    expect(one('godot').atr.acesso).toEqual([UNKNOWN])
    // No ChatGPT without a remote server in the data.
    expect(ITEMS.filter((e) => e.atr.alvo.includes('chatgpt')).map((e) => e.id)).toEqual(['supabase-mcp'])
  })

  it('pack: adds up what it has, intersects where it runs, takes the worst security level', () => {
    const rev = PACKS.find((p) => p.id === 'reversa-pc')!.atr
    expect(rev.uso).toContain('seguranca')
    const items = CATALOG.pacotes.find((p) => p.id === 'reversa-pc')!.mods.map(one)
    expect(rev.so).toEqual(['win', 'mac', 'linux'].filter((o) => items.every((e) => e.atr.so.includes(o))))
    expect(rev.estrelas).toBe(items.reduce((n, e) => n + e.atr.estrelas, 0))
    const local = PACKS.find((p) => p.id === 'ia-local')!.atr
    expect(local.rede).toEqual(['offline'])
  })
})

describe('search', () => {
  it('tolerates typos, accents and the beginning of the word', () => {
    const search = (q: string) => ids(filterEntries(ITEMS, withChange({ q }), ctx).lista)
    expect(search('olama')[0]).toBe('ollama')
    expect(search('blendr')).toContain('blender')
    expect(search('superpowres')[0]).toBe('superpowers')
    expect(search('dublagem').length).toBeGreaterThan(3)
    expect(search('seguranca')).toEqual(search('segurança'))
    expect(search('godo')).toEqual(expect.arrayContaining(['godot', 'godot-mcp']))
    expect(search('zzqxj')).toEqual([])
  })
  it('searches the name, the description and the tags, and the name weighs more', () => {
    expect(scoreSearch(one('ollama').busca, 'ollama')).toBeGreaterThan(scoreSearch(one('open-webui').busca, 'ollama'))
    expect(ids(filterEntries(ITEMS, withChange({ q: 'transcribe' }), ctx).lista)).toContain('whisper')
    expect(ids(filterEntries(ITEMS, withChange({ q: 'Python' }), ctx).lista).length).toBeGreaterThan(10)
    expect(distance('blendr', 'blender')).toBe(1)
    expect(distance('ab', 'ba')).toBe(1)
  })
})

describe('filter and counts', () => {
  it('values of the same group add up; different groups intersect', () => {
    const skills = filterEntries(ITEMS, withChange({ f: { tipo: ['skill'] } }), ctx).lista
    const skillsAndPlugins = filterEntries(ITEMS, withChange({ f: { tipo: ['skill', 'plugin'] } }), ctx).lista
    expect(skillsAndPlugins.length).toBeGreaterThan(skills.length)
    const games = filterEntries(ITEMS, withChange({ f: { tipo: ['skill'], uso: ['jogos'] } }), ctx).lista
    expect(games.every((e) => e.atr.tipo.includes('skill') && e.atr.uso.includes('jogos'))).toBe(true)
  })
  it('the count of each value is what shows up when only it is checked, keeping the other groups', () => {
    const f = withChange({ f: { tipo: ['skill'], so: ['win'] } })
    const r = filterEntries(ITEMS, f, ctx)
    for (const kind of ['skill', 'plugin', 'mcp']) {
      const checked = filterEntries(ITEMS, { ...f, f: { ...f.f, tipo: [kind] } }, ctx).lista.length
      expect(r.contagens.f.tipo[kind], kind).toBe(checked)
    }
    for (const osOnly of ['win', 'mac', 'linux']) expect(r.contagens.f.so[osOnly], osOnly).toBe(filterEntries(ITEMS, { ...f, f: { ...f.f, so: [osOnly] } }, ctx).lista.length)
    expect(r.contagens.dias[0]).toBe(r.lista.length)
  })
  it('stars from/to, recently updated, support and the hidden new ones', () => {
    const r = filterEntries(ITEMS, withChange({ estrelasMin: 1000, estrelasMax: 20000 }), ctx).lista
    expect(r.every((e) => e.atr.estrelas >= 1000 && e.atr.estrelas <= 20000)).toBe(true)
    const week = filterEntries(ITEMS, withChange({ dias: 7 }), ctx).lista
    expect(week.every((e) => NOW - e.atr.push <= 7 * 864e5)).toBe(true)
    const defaults = filterEntries(ITEMS, { ...emptyFilter() }, ctx)
    expect(defaults.lista.every((e) => e.atr.estrelas >= CATALOG.limiteEstrelas)).toBe(true)
    expect(defaults.lista.length + defaults.contagens.novos).toBe(ITEMS.length)
  })
  it('fits on the PC and status on the computer come from the context', () => {
    const naoCabe = (id: string) => id === 'wan22'
    const r = filterEntries(ITEMS, withChange({ cabe: true }), { ...ctx, naoCabe })
    expect(ids(r.lista)).not.toContain('wan22')
    expect(r.contagens.cabe).toBe(ITEMS.length - 1)
    const estado = (id: string) => (id === 'ollama' ? 'atualizar' : id === 'superpowers' ? 'instalado' : null)
    expect(ids(filterEntries(ITEMS, withChange({ f: { estado: ['atualizar'] } }), { ...ctx, estado }).lista)).toEqual(['ollama'])
    expect(ids(filterEntries(ITEMS, withChange({ f: { estado: ['instalado'] } }), { ...ctx, estado }).lista).sort()).toEqual(['ollama', 'superpowers'])
    expect(filterEntries(ITEMS, withChange({ f: { estado: ['nao'] } }), { ...ctx, estado }).lista).toHaveLength(ITEMS.length - 2)
    const packs = filterEntries(PACKS, withChange({ cabe: true }), { ...ctx, naoCabe })
    expect(packs.lista.every((p) => !p.itens.includes('wan22'))).toBe(true)
  })
  it('not enough disk only when the size and the free space are known', () => {
    expect(notEnoughDisk(one('fooocus').atr, 20)).toBe(true)
    expect(notEnoughDisk(one('fooocus').atr, 80)).toBe(false)
    expect(notEnoughDisk(one('fooocus').atr, null)).toBe(false)
    expect(notEnoughDisk(one('ollama').atr, 1)).toBe(false)
  })
})

describe('sort order', () => {
  it('relevance, stars, updated, size and name', () => {
    const list = (ordem: Filter['ordem'], q = '') => filterEntries(ITEMS, withChange({ ordem, q }), { ...ctx, lang: 'en' }).lista
    const stars = list('estrelas')
    expect(stars.every((e, i) => !i || stars[i - 1]!.atr.estrelas >= e.atr.estrelas)).toBe(true)
    const size = list('tamanho').filter((e) => e.atr.tamanhoMb != null)
    expect(size.every((e, i) => !i || size[i - 1]!.atr.tamanhoMb! <= e.atr.tamanhoMb!)).toBe(true)
    expect(list('tamanho').at(-1)!.atr.tamanhoMb).toBeNull()
    const upd = list('atualizado')
    expect(upd.every((e, i) => !i || upd[i - 1]!.atr.push >= e.atr.push)).toBe(true)
    const names = list('nome').map((e) => e.nomeEn)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
    expect(list('relevancia', 'godot')[0]!.id).toMatch(/^godot/)
  })
})

describe('address', () => {
  it('round-trips through the URL, without losing the other parameters', () => {
    let f = withChange({ q: 'voz', estrelasMin: 500, dias: 30, cabe: true, ordem: 'tamanho' })
    f = toggle(toggle(toggle(f, 'tipo', 'app'), 'so', 'win'), 'licenca', 'MIT')
    const p = toParams(f, new URLSearchParams('lang=en&item=ollama'))
    expect(p.get('lang')).toBe('en')
    expect(p.get('item')).toBe('ollama')
    expect(hasFilterInUrl(p)).toBe(true)
    expect(fromParams(p)).toEqual(f)
    expect(activeFilterCount(f)).toBe(7)
    expect(toggle(f, 'tipo', 'app').f.tipo).toBeUndefined()
    expect(toParams(emptyFilter()).toString()).toBe('')
  })
  it('an unknown or malformed value is left out', () => {
    const f = fromParams(new URLSearchParams('ia=cursor,nada&so=win,<script>&emin=-5&ordem=xyz&placa=amd'))
    expect(f.f.alvo).toEqual(['cursor'])
    expect(f.f.so).toEqual(['win'])
    expect(f.f.gpu).toEqual(['amd'])
    expect(f.estrelasMin).toBe(0)
    expect(f.ordem).toBe('relevancia')
  })
})

describe('values of each group', () => {
  it('fixed ones in order, and license and language by the most common, with "não informado" at the end', () => {
    expect(facetValues('so', ITEMS)).toEqual(['win', 'mac', 'linux'])
    const license = facetValues('licenca', ITEMS)
    expect(license[0]).toBe('MIT')
    expect(license.at(-1)).toBe(UNKNOWN)
    expect(facetValues('linguagem', ITEMS)).toContain('Python')
    expect(facetValues('tipo', ITEMS, CATALOG)).toEqual(expect.arrayContaining(Object.keys(CATALOG.tipos)))
    for (const k of FACETS) expect(Array.isArray(facetValues(k, ITEMS, CATALOG)), k).toBe(true)
  })
  it('fast: the whole catalog, with search and counts, in a few milliseconds', () => {
    // The best of 10 rounds: the machine busy with other things does not break the test.
    let best = Infinity
    for (let i = 0; i < 10; i++) {
      const t = performance.now()
      filterEntries(ITEMS, withChange({ q: 'blendr videos dublagm', f: { so: ['win'] } }), ctx)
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
    expect(valueLabel('licenca', 'MIT', 'en')).toBe('MIT')
    expect(valueLabel('linguagem', UNKNOWN, 'en')).toBe('Not stated')
    expect(DAY_STEPS.map((d) => daysLabel(d, 'pt'))).toContain('Últimos 30 dias')
  })
})
