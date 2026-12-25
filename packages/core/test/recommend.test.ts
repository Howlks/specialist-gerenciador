// The advisor's catalog side (core/advisor.md R3 to R6): the match with the task, what never comes in and the order. The
// library side, with a real controller in a fake home, is in packages/cli/test/controller.test.ts.
import { TABLE_AIS, type Ai } from 'specialist-context'
import { describe, expect, it } from 'vitest'
import { MAX_CHANGES, MAX_INSTALL, recommend, taskWords, type AdvisorController } from '../src/node/recommend.ts'
import { searchRequest } from '../src/request-search.ts'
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
const ask = (cat: Catalog | null, ctl = controller(), ai: Ai = 'claude', task = 'edit a video') => recommend(ctl, task, { ai, os: 'linux', catalog: cat })
const ids = (r: ReturnType<typeof ask>) => r.install.map((i) => i.id)

describe('the match with the task', () => {
  it("the words are the person's own, from the name, the categories and the description", () => {
    const m = item('cutter', { sub: 'Corta legendas', en: { sub: 'Cuts captions' } })
    expect(taskWords(m, 'vídeos com captions', [{ video: 'Vídeo' }])).toEqual(['vídeos', 'captions'])
    expect(taskWords(m, 'xyzzy')).toEqual([])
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
    const video = (ai: 'claude' | 'codex' = 'claude') => ask(cat, have, ai, 'a video')
    expect(ids(video()).sort()).toEqual(['good', 'plugin'])
    expect(video().install.find((i) => i.id === 'good')).toMatchObject({ security: 'warning', tokens: null, insideAi: true, reason: 'Matches the task (video).' })
    expect(ids(video('codex'))).toEqual(['good'])
  })

  it('in the other AIs: connectors and skills with an install recipe there, never a plugin or an agent', () => {
    const connector = (id: string, args: string) => item(id, { kind: 'mcp', i: { t: 'cmd', c: [`claude mcp add --scope user ${args}`] } })
    const agent = item('crew', { kind: 'agent', i: { t: 'agentfile', url: 'https://github.com/a/crew', dir: 'crew', agents: [{ file: 'a.md', name: 'a' }] } })
    const cat = catalog([
      item('portable', { targets: ['cursor', 'codex'] }),
      item('claude-only', { i: { t: 'cmd', c: ['claude skill add claude-only'] } }),
      connector('remote', '--transport http remote https://mcp.example.com/mcp'),
      connector('old', '--transport sse old https://mcp.example.com/sse'),
      item('plug', { kind: 'plugin', i: { t: 'cmd', c: ['claude plugin install plug@x'] } }),
      agent,
    ])
    for (const ai of TABLE_AIS) expect(ids(ask(cat, controller(), ai, 'a video')).sort(), ai).toEqual(['antigravity', 'opencode'].includes(ai) ? ['portable', 'remote'] : ['old', 'portable', 'remote'])
    // An agent goes into Claude Code: it is not a program that runs next to it.
    expect(ask(catalog([agent]), controller(), 'claude', 'a video').install).toMatchObject([{ id: 'crew', insideAi: true }])
    expect(ids(ask(catalog([agent]), controller(), 'cursor', 'a video'))).toEqual([])
  })

  it('is the search of the catalog for the same words, in its order, and stops at the limit', () => {
    const many = Array.from({ length: 8 }, (_, n) => item(`v${n}`, { gh: { stars: n } }))
    const packs = [{ id: 'p', name: 'Pacote', en: { name: 'Pack' }, goal: 'edit a video', theme: 'video', mods: ['v0'] }]
    const cat = catalog(many, packs)
    const r = ask(cat, controller(), 'claude', 'a video')
    expect(ids(r)).toEqual(searchRequest('a video', cat).items.slice(0, MAX_INSTALL).map((m) => m.id))
    expect(r.install).toHaveLength(MAX_INSTALL)
    expect(r.install.find((i) => i.id === 'v0')!.reason).toBe('Matches the task (video), and is in the "Pack" pack.')
  })

  it('the profile does not change what to install; without a catalog, nothing to install', () => {
    const cat = catalog([item('one'), item('edit')])
    expect(ids(ask(cat, controller({ profile: false })))).toEqual(ids(ask(cat)))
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
    expect(ask(null, controller({ enable: [ctx('x', { id: '--all' })] })).turnOn).toBeNull()
  })

  it('a long list stops at the limit and says how many are left', () => {
    const r = ask(null, controller({ store: Array.from({ length: 14 }, (_, n) => ctx(`s${n}`)) }))
    expect([r.stash!.items.length, r.stash!.more]).toEqual([MAX_CHANGES, 4])
  })

  it('no profile for the task: nothing is turned on or stashed', () => {
    expect(ask(null, controller({ profile: false, store: [ctx('a')], enable: [ctx('b')] }))).toMatchObject({ profile: null, turnOn: null, stash: null })
  })
})

describe('the team policy (core/team-policy.md R16)', () => {
  const policy = (p: object) => [{ scope: 'project' as const, file: '/p.json', policy: { version: 1 as const, forbidden: { items: [], owners: [] }, required: [], ...p } }]
  const withPolicy = (cat: Catalog, p: object, ctl = controller(), policyItems?: Record<string, CatalogItem>) => recommend(ctl, 'a video', { ai: 'claude', os: 'linux', catalog: cat, policy: policy(p), policyItems })

  it('an item it refuses, or that brings a refused one along, is not suggested', () => {
    const cat = catalog([item('good'), item('bad'), item('needs-bad', { deps: ['bad'] })])
    expect(ids(withPolicy(cat, {})).sort()).toEqual(['bad', 'good', 'needs-bad'])
    expect(ids(withPolicy(cat, { forbidden: { items: ['bad'], owners: [] } }))).toEqual(['good'])
    expect(ids(withPolicy(cat, { allowed: { items: ['needs-bad'], owners: [] } }))).toEqual([])
  })

  it('a short allowed list does not change the weight of the words', () => {
    const cat = catalog([item('good', { sub: 'video captions' }), ...Array.from({ length: 9 }, (_, n) => item(`v${n}`))])
    const task = 'video captions for a wedding'
    const search = (allowed: Catalog) => searchRequest(task, cat, { allowed }).items.map((m) => m.id)
    expect(search(cat)).toEqual(['good'])
    expect(search({ ...cat, items: cat.items.slice(0, 1) })).toEqual(['good'])
    // Without the best answer, the next ones answer.
    expect(search({ ...cat, items: cat.items.slice(1, 3) })).toEqual(ids(recommend(controller(), task, { ai: 'claude', os: 'linux', catalog: cat, policy: policy({ allowed: { items: ['v0', 'v1'], owners: [] } }) })))
  })

  it('a refused item is not turned on and a required one is not stashed, also when the AI does not see it in the catalog', () => {
    const enable = [ctx('bad', { catalogId: 'bad' }), ctx('fine')]
    const store = [ctx('must', { catalogId: 'must' }), ctx('extra')]
    const r = withPolicy(catalog([]), { forbidden: { items: ['bad'], owners: [] }, required: ['must'] }, controller({ enable, store }), { bad: item('bad'), must: item('must') })
    expect(r.turnOn!.items.map((i) => i.name)).toEqual(['fine'])
    expect(r.stash!.items.map((i) => i.name)).toEqual(['extra'])
    expect(r.turnOn!.command + r.stash!.command).not.toMatch(/bad|must/)
  })
})
