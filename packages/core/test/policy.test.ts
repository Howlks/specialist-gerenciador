// The team policy: format, evaluation, the plan, the files and the audit (core/team-policy.md).
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { PolicyError, findProjectPolicy, loadPolicy, requirePolicy } from '../src/node/policy.ts'
import { buildPlan } from '../src/plan.ts'
import { auditPolicy, itemOwners, itemsOfRepo, parsePolicy, policyRefusal, policyWarnings, repoRefusals, withoutRefused, type Policy, type PolicySource } from '../src/policy.ts'
import type { Catalog } from '../src/types.ts'
import { write } from './fake-home.ts'
import { tempFolder } from './temp-folder.ts'

const item = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), repo: `Good/${id}`, kind: 'skill', env: ['ccpc'], i: { t: 'cmd', c: [`run ${id}`] }, ...over })
const catalog = normalizeCatalog({
  version: 1, starThreshold: 0, categories: {}, kinds: { skill: 'Skill', app: 'App' }, environments: { ccpc: {} }, prerequisites: {}, packs: [],
  items: [item('one'), item('two', { deps: ['bad'] }), item('bad', { repo: 'Evil/bad' }), item('app', { kind: 'app' }), item('own', { private: true })],
} as unknown as Catalog)
const index = indexCatalog(catalog)
const read = (p: unknown) => parsePolicy(JSON.stringify(p))
const source = (p: Record<string, unknown>, scope: PolicySource['scope'] = 'project'): PolicySource => {
  const { policy, problems } = read({ version: 1, ...p })
  expect(problems).toEqual([])
  return { scope, file: `/${scope}.json`, policy: policy as Policy }
}
const why = (id: string, ...s: PolicySource[]) => policyRefusal(index.byId[id]!, s)
const plan = (ids: string[], policy?: PolicySource[]) => buildPlan(ids, catalog, index, { os: 'linux', base: '/b', home: '/h', ...(policy ? { policy } : {}) })

describe('policy: the format', () => {
  it('only the version is required; a missing "allowed" restricts nothing', () => {
    expect(read({ version: 1 }).policy).toEqual({ version: 1, forbidden: { items: [], owners: [] }, required: [] })
    expect(read({ version: 1, forbidden: { owners: ['EVIL'] } }).policy!.forbidden.owners).toEqual(['evil'])
  })

  it.each([
    ['another version', { version: 2 }, /version/],
    ['an unknown key', { version: 1, skipWarnings: true }, /skipWarnings/],
    ['an unknown key inside', { version: 1, allowed: { itens: [] } }, /allowed\.itens/],
    ['not a list', { version: 1, required: 'one' }, /required/],
    ['not texts', { version: 1, forbidden: { items: [1] } }, /forbidden\.items/],
    ['a bad id', { version: 1, required: ['../x'] }, /invalid value/],
    ['a bad owner', { version: 1, allowed: { owners: ['a/b'] } }, /invalid value/],
    ['a repeated owner in another case', { version: 1, allowed: { owners: ['a', 'A'] } }, /repeated/],
    ['required and forbidden', { version: 1, forbidden: { items: ['one'] }, required: ['one'] }, /both/],
    ['a list at the top', [], /JSON object/],
  ])('%s', (_what, data, about) => {
    const r = read(data)
    expect(r.policy).toBeNull()
    expect(r.problems.map((p) => p.en).join('\n')).toMatch(about)
  })

  it('every problem comes at once', () => {
    expect(read({ version: 3, x: 1, required: ['!'] }).problems).toHaveLength(3)
    expect(parsePolicy('{').policy).toBeNull()
  })
})

describe('policy: evaluation', () => {
  it('forbidden item and owner, the allowed list, and forbidden beats allowed', () => {
    expect(why('one', source({}))).toBeNull()
    expect(why('one', source({ forbidden: { items: ['one'] }, allowed: { items: ['one'] } }))!.reason).toBe('forbidden-item')
    expect(why('bad', source({ forbidden: { owners: ['EVIL'] } }))).toMatchObject({ reason: 'forbidden-owner', owner: 'evil' })
    expect(why('bad', source({ allowed: { owners: ['good'] } }))!.reason).toBe('not-allowed')
    expect(why('one', source({ allowed: { owners: ['good'] } }))).toBeNull()
    expect(why('one', source({ allowed: {} }))!.reason).toBe('not-allowed')
  })

  it('each file decides, and the first refusal is the one shown', () => {
    const project = source({ allowed: { items: ['one'] } })
    const machine = source({ forbidden: { items: ['one', 'bad'] } }, 'machine')
    expect(why('one', project, machine)).toMatchObject({ scope: 'machine', reason: 'forbidden-item' })
    expect(why('bad', project, machine)).toMatchObject({ scope: 'project', reason: 'not-allowed' })
  })

  it('the owner is also the one the item is installed from', () => {
    const m = { ...index.byId.one!, i: { t: 'repo' as const, url: 'https://github.com/Evil/x.git', dir: 'x' } }
    expect(itemOwners(m)).toEqual(['good', 'evil'])
    expect(itemOwners({ repo: 'a/b', i: { t: 'cmd', c: ['claude plugin marketplace add Third/market', 'claude plugin install x@market'] } })).toEqual(['a', 'third'])
    expect(itemOwners({ repo: 'a/b', i: { t: 'cmd', c: ['npx skills@1.2.3 add Fourth/skills --skill x -g -y'] } })).toEqual(['a', 'fourth'])
    expect(policyRefusal(m, [source({ allowed: { owners: ['good'] } })])!.reason).toBe('not-allowed')
    expect(policyRefusal(m, [source({ forbidden: { owners: ['evil'] } })])!.reason).toBe('forbidden-owner')
  })

  it('a repository, for analyze: the answer install gives for its catalog items, or for its owner when it has none', () => {
    const clone = { ...index.byId.one!, id: 'clone', repo: 'good/other', i: { t: 'repo' as const, url: 'https://github.com/Evil/bad.git', dir: 'x' } }
    const items = [...catalog.items, clone]
    expect(itemsOfRepo('evil/BAD', items).map((m) => m.id)).toEqual(['bad', 'clone'])
    const forbidden = [source({ forbidden: { items: ['bad'] } })]
    expect(repoRefusals('evil/bad', items, forbidden)).toEqual([policyRefusal(index.byId.bad!, forbidden)])
    const owner = [source({ forbidden: { owners: ['evil'] } })]
    expect(repoRefusals('Evil/other', items, owner)).toMatchObject([{ id: 'Evil/other', reason: 'forbidden-owner', owner: 'evil' }])
    // Allowed by its id, although the owner is not on the list.
    expect(repoRefusals('evil/bad', catalog.items, [source({ allowed: { items: ['bad'] } })])).toEqual([])
    expect(repoRefusals('evil/other', items, [source({ allowed: { items: ['bad'] } })])).toMatchObject([{ reason: 'not-allowed' }])
    expect(repoRefusals('good/new', items, [source({ allowed: { owners: ['good'] } })])).toEqual([])
    expect(repoRefusals('evil/bad', items, [])).toEqual([])
  })

  it('the catalog to search is without what an install would refuse, packs and dependencies included', () => {
    const cat = { ...catalog, packs: [{ id: 'p', name: 'P', mods: ['one', 'two'] }, { id: 'q', name: 'Q', mods: ['one'] }] } as unknown as Catalog
    const left = withoutRefused(cat, {}, [source({ forbidden: { items: ['bad'] } })])
    expect(left.items.map((m) => m.id)).toEqual(['one', 'app', 'own'])
    expect(left.packs.map((p) => p.id)).toEqual(['q'])
    // A dependency the catalog does not show is judged too.
    const hidden = { ...cat, items: cat.items.filter((m) => m.id !== 'bad') }
    expect(withoutRefused(hidden, index.byId, [source({ forbidden: { items: ['bad'] } })]).items.map((m) => m.id)).not.toContain('two')
    expect(withoutRefused(cat, {}, [])).toBe(cat)
  })

  it('a private item needs its id: the owner it declares does not count', () => {
    expect(why('own', source({ allowed: { owners: ['good'] } }))!.reason).toBe('not-allowed')
    expect(why('own', source({ allowed: { items: ['own'] } }))).toBeNull()
  })

  it('warns about what the catalog cannot answer for', () => {
    expect(policyWarnings([source({ required: ['app', 'ghost'] })], index.byId).map((w) => [w.id, w.code])).toEqual([['app', 'kind'], ['ghost', 'unknown']])
  })
})

describe('policy: the plan', () => {
  const policy = [source({ forbidden: { items: ['bad'] } })]
  it('a refused dependency stops the whole request and says what pulled it in', () => {
    const p = plan(['one', 'two'], policy)
    expect(p.items).toEqual([])
    expect(p.prereqs).toEqual([])
    expect(p.refused).toMatchObject([{ id: 'bad', via: 'two', reason: 'forbidden-item' }])
  })
  it('an item that installs the analyzed commit goes through the policy: no clone, fetch or checkout of a refused one', () => {
    const commit = 'a'.repeat(40)
    const url = 'https://github.com/Evil/x'
    const pinned = (id: string, kind: string, i: object) => item(id, { repo: 'Evil/x', kind, i, security: { level: 'ok', commit } })
    const cat = normalizeCatalog({ ...catalog, items: [pinned('app-x', 'app', { t: 'repo', url, dir: 'x' }), pinned('skill-x', 'skill', { t: 'skilldir', url, dir: 'x' }), pinned('agent-x', 'agent', { t: 'agentfile', url, dir: 'x', agents: ['x.md'] })] } as unknown as Catalog)
    const build = (id: string, ai: 'claude' | 'cursor', policy: PolicySource[]) => buildPlan([id], cat, indexCatalog(cat), { os: 'linux', base: '/b', home: '/h', ai, policy })
    for (const [id, ai] of [['app-x', 'claude'], ['skill-x', 'claude'], ['skill-x', 'cursor'], ['agent-x', 'claude']] as const) {
      expect(JSON.stringify(build(id, ai, [source({ allowed: { owners: ['evil'] } })]).items[0]!.steps), id).toContain(commit)
      for (const p of [{ forbidden: { items: [id] } }, { forbidden: { owners: ['evil'] } }, { allowed: { owners: ['good'] } }]) {
        const refused = build(id, ai, [source(p)])
        expect(refused.items, id).toEqual([])
        expect(refused.prereqSteps, id).toEqual([])
        expect(refused.refused, id).toHaveLength(1)
      }
    }
  })
  it('without a policy, or with nothing refused, the plan is the same', () => {
    const steps = (x: ReturnType<typeof plan>) => x.items.map((it) => [it.m.id, it.steps])
    expect(steps(plan(['one'], policy))).toEqual(steps(plan(['one'])))
    expect(plan(['two']).refused).toEqual([])
    expect(plan(['two']).items.map((it) => it.m.id)).toEqual(['bad', 'two'])
  })
})

describe('policy: the files', () => {
  const setup = () => {
    const home = tempFolder('sa-policy-')
    const repo = join(home, 'work', 'repo')
    mkdirSync(join(repo, '.git'), { recursive: true })
    mkdirSync(join(repo, 'a', 'b'), { recursive: true })
    return { home, repo }
  }
  const ONE = { version: 1, forbidden: { items: ['one'] } }

  it('finds the nearest one above, stops at .git and never looks at the home folder', () => {
    const { home, repo } = setup()
    write(join(home, 'specialist-policy.json'), ONE)
    write(join(home, 'work', 'specialist-policy.json'), ONE)
    expect(findProjectPolicy(join(repo, 'a', 'b'), home)).toBeNull()
    expect(findProjectPolicy(home, home)).toBeNull()
    write(join(repo, 'specialist-policy.json'), ONE)
    expect(findProjectPolicy(join(repo, 'a', 'b'), home)).toBe(join(repo, 'specialist-policy.json'))
    write(join(repo, 'a', 'specialist-policy.json'), ONE)
    expect(findProjectPolicy(join(repo, 'a', 'b'), home)).toBe(join(repo, 'a', 'specialist-policy.json'))
  })

  it('project first, then machine; no file is no policy; read again on every call', () => {
    const { home, repo } = setup()
    expect(loadPolicy({ home, project: repo })).toEqual({ files: [], sources: [] })
    write(join(home, '.specialist-agent', 'policy.json'), ONE)
    write(join(repo, 'specialist-policy.json'), ONE)
    expect(requirePolicy({ home, project: repo }).map((s) => s.scope)).toEqual(['project', 'machine'])
    expect(requirePolicy({ home }).map((s) => s.scope)).toEqual(['machine'])
    write(join(repo, 'specialist-policy.json'), { version: 1 })
    const again = loadPolicy({ home, project: repo })
    expect(again.sources[0]!.policy.forbidden.items).toEqual([])
    expect(again.files[0]!.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('a file that is there and cannot be used is never ignored', () => {
    const { home, repo } = setup()
    const file = join(repo, 'specialist-policy.json')
    for (const bad of ['{', JSON.stringify({ version: 1, extra: 1 }), JSON.stringify({ version: 1 }) + ' '.repeat(300 * 1024)]) {
      write(file, bad)
      expect(() => requirePolicy({ home, project: repo }), bad.slice(0, 30)).toThrow(PolicyError)
    }
    const other = setup()
    mkdirSync(join(other.repo, 'specialist-policy.json'))
    expect(() => requirePolicy({ home: other.home, project: other.repo })).toThrow(PolicyError)
  })
})

describe('policy: the audit', () => {
  const file = (valid = true) => ({ scope: 'project' as const, file: '/project.json', sha256: null, valid, problems: [] })
  it('missing, disabled, refused and conflicts', () => {
    const s = [source({ required: ['one', 'two', 'bad'], forbidden: { owners: ['evil'] } })]
    const a = auditPolicy([file()], s, index.byId, { kind: 'machine', present: ['one', 'bad', 'app'], disabled: ['one'], outsideCatalog: 3 })
    expect(a).toMatchObject({ ok: false, missing: ['two'], disabled: ['one'], outsideCatalog: 3 })
    expect(a.refused.map((r) => r.id)).toEqual(['bad'])
    expect(a.conflicts.map((r) => r.id)).toEqual(['bad'])
  })
  it('ok only with valid files and empty lists', () => {
    const s = [source({ required: ['one'] })]
    expect(auditPolicy([file()], s, index.byId, { kind: 'manifest', present: ['one'] }).ok).toBe(true)
    expect(auditPolicy([file(false)], s, index.byId, { kind: 'manifest', present: ['one'] }).ok).toBe(false)
  })
})
