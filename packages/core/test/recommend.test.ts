// The advisor's catalog side (core/advisor.md R3 to R6): the match with the task, what never comes in and the order. The
// library side, with a real controller in a fake home, is in packages/cli/test/controller.test.ts.
import { describe, expect, it } from 'vitest'
import { MAX_CHANGES, MAX_INSTALL, recommend, taskMatch, type AdvisorController } from '../src/node/recommend.ts'
import type { Catalog, CatalogItem } from '../src/types.ts'

const item = (id: string, over: Record<string, unknown> = {}): CatalogItem =>
  ({ id, name: id, repo: `a/${id}`, kind: 'skill', env: ['ccpc'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], cats: ['video'], req: {}, gh: { stars: 1 }, i: { t: 'cmd', c: [`npx -y skills@1.9.1 add a/${id} -a claude-code -g -y`] }, sub: '', what: '', ...over }) as unknown as CatalogItem
const catalog = (items: CatalogItem[], packs: unknown[] = []) => ({ version: 1, starThreshold: 1, categories: { video: 'Vídeo' }, kinds: {}, environments: {}, prerequisites: {}, items, packs }) as unknown as Catalog
const VIDEO = { id: 'video', name: 'Vídeo', description: '', keywords: ['video'], categories: ['video'], catalogItems: [], include: [], exclude: [] }
type Ctx = ReturnType<AdvisorController['items']>[number]
const ctx = (id: string, over: Partial<Ctx> = {}): Ctx => ({ id: `claude:skill:${id}`, ai: 'claude', kind: 'skill', name: id, description: '', scope: 'user', path: '', enabled: true, tokens: 10, cost: 10, tags: [], manageable: true, ...over })
const controller = (o: { profile?: boolean; items?: Ctx[]; enable?: Ctx[]; store?: Ctx[]; found?: string[] } = {}): AdvisorController => ({
  items: () => o.items ?? [],
  profiles: () => [VIDEO],
  find: () => ({ items: (o.found ?? []).map((id) => ({ id, name: id, kind: 'skill', ai: 'claude' as const, summary: '', enabled: true, score: 1 })), profile: o.profile === false ? null : { id: 'video', name: 'Vídeo' } }),
  profilePlan: () => ({ ai: 'claude' as const, enable: o.enable ?? [], store: o.store ?? [], pinned: [], profile: VIDEO }),
})
const ask = (cat: Catalog | null, ctl = controller(), ai: 'claude' | 'codex' = 'claude', task = 'edit a video') => recommend(ctl, task, { ai, os: 'linux', catalog: cat })
const ids = (r: ReturnType<typeof ask>) => r.install.map((i) => i.id)

describe('the match with the task', () => {
  it("a word in the name or category is worth 2, in the description 1, and the words are the person's own", () => {
    const m = item('cutter', { sub: 'Corta legendas', en: { sub: 'Cuts captions' } })
    expect(taskMatch(m, 'vídeos com captions', [{ video: 'Vídeo' }])).toEqual({ points: 3, words: ['vídeos', 'captions'] })
    expect(taskMatch(m, 'xyzzy')).toEqual({ points: 0, words: [] })
  })
})

describe('what to install', () => {
  it('never a blocked, risky, advanced or installed item, nor one with no install for this AI', () => {
    const security = (over: object) => ({ security: { level: 'ok', checks: [], findings: [], ...over } })
    const cat = catalog([
      item('good', security({ level: 'warning' })),
      item('blocked', security({ reviewed: { blocked: true } })),
      item('risky', security({ level: 'risk' })),
      item('hard', { advanced: 1 }),
      item('have'),
      item('plugin', { kind: 'plugin', i: { t: 'cmd', c: ['claude plugin install plugin@x'] } }),
      item('windows', { os: { win: 1, mac: 0, linux: 0 } }),
    ])
    const have = controller({ items: [ctx('have', { catalogId: 'have' })] })
    expect(ids(ask(cat, have)).sort()).toEqual(['good', 'plugin'])
    expect(ask(cat, have).install.find((i) => i.id === 'good')).toMatchObject({ security: 'warning', tokens: null, insideAi: true, reason: 'Matches the task (video).' })
    expect(ids(ask(cat, have, 'codex'))).not.toContain('plugin')
  })

  it('orders by points, then the pack of the theme, then stars, and stops at the limit', () => {
    const many = Array.from({ length: 8 }, (_, n) => item(`v${n}`, { gh: { stars: n } }))
    const packs = [{ id: 'p', name: 'Pacote', en: { name: 'Pack' }, theme: 'video', mods: ['v0'] }]
    const r = ask(catalog([...many, item('edit', { gh: { stars: 0 } })], packs))
    expect(ids(r)).toEqual(['edit', 'v0', 'v7', 'v6', 'v5'])
    expect(r.install).toHaveLength(MAX_INSTALL)
    expect(r.install[1]!.reason).toBe('Matches the task (video), and is in the "Pack" pack.')
  })

  it('without a profile, one word in common is not enough; without a catalog, nothing to install', () => {
    const cat = catalog([item('one'), item('edit')])
    expect(ids(ask(cat, controller({ profile: false })))).toEqual(['edit'])
    expect(ids(ask(null))).toEqual([])
  })
})

describe('what to turn on and stash', () => {
  it('keeps on what the task finds and a connector that only lists names, and orders by weight', () => {
    const store = [ctx('small', { cost: 5 }), ctx('big', { cost: 50 }), ctx('useful'), ctx('names', { kind: 'mcp', tokens: 10, fullTokens: 900 }), ctx('full', { kind: 'mcp', cost: 20, tokens: 20, fullTokens: 20 })]
    const r = ask(null, controller({ store, found: ['claude:skill:useful'], items: store }))
    expect(r.stash!.items.map((i) => i.name)).toEqual(['big', 'full', 'small'])
    expect(r.stash).toMatchObject({ tokens: 75, more: 0, command: 'specialist-agent library store claude:skill:big claude:skill:full claude:skill:small --ai claude' })
    expect(r.stash!.undo).toMatch(/^specialist-agent library return claude:skill:big /)
    // The five that are on: 10 + 10 + 10 + 10 + 20.
    expect(r.tokensNow).toBe(60)
  })

  it('an id with a space or a shell character never goes into a command: it is only counted', () => {
    const r = ask(null, controller({ enable: [ctx('ok'), ctx('a b'), ctx('x;rm')] }))
    expect(r.turnOn).toMatchObject({ more: 2, command: 'specialist-agent library return claude:skill:ok --ai claude' })
    expect(ask(null, controller({ enable: [ctx('a&b')] })).turnOn).toBeNull()
  })

  it('a long list stops at the limit and says how many are left', () => {
    const r = ask(null, controller({ store: Array.from({ length: 14 }, (_, n) => ctx(`s${n}`)) }))
    expect([r.stash!.items.length, r.stash!.more]).toEqual([MAX_CHANGES, 4])
  })

  it('no profile for the task: nothing is turned on or stashed', () => {
    expect(ask(null, controller({ profile: false, store: [ctx('a')], enable: [ctx('b')] }))).toMatchObject({ profile: null, turnOn: null, stash: null })
  })
})
