// The private catalog as untrusted input (core/private-catalog.md): what joins, what is dropped and what leaves it out.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { advancedPacksOf, indexCatalog, isAdvancedItem, isNew, parseCatalogText, securityLevel } from '../src/catalog.ts'
import { buildPlan } from '../src/plan.ts'
import { parsePolicy } from '../src/policy.ts'
import { MAX_PRIVATE_ITEMS, hasHiddenChars, isPrivate, mergePrivateCatalog, privateUrlProblem } from '../src/private-catalog.ts'
import type { Catalog } from '../src/types.ts'

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json')
const pub = parseCatalogText(readFileSync(FILE, 'utf8'), 'test')
const before = JSON.stringify(pub)
const PUBLIC = pub.items.find((m) => m.i.t === 'cmd' && m.kind === 'skill')!

const item = (over: Record<string, unknown> = {}) => ({
  id: 'acme-review',
  name: 'Acme review',
  repo: 'acme/review-skill',
  kind: 'skill',
  env: ['ccpc'],
  sub: 'Our review rules',
  i: { t: 'skilldir', url: 'https://github.com/acme/review-skill', dir: 'acme-review' },
  ...over,
})
const file = (items: unknown[] = [item()], packs?: unknown[]) => ({ version: 1, items, ...(packs ? { packs } : {}) })
const merge = (data: unknown, cat: Catalog = pub) => mergePrivateCatalog(cat, data)
const recipe = (over: Record<string, unknown>) => item({ i: { ...item().i, ...over } })
/** The whole private catalog is out and the public one is the same object. */
const refused = (data: unknown, about: RegExp) => {
  const r = merge(data)
  expect(r.catalog).toBe(pub)
  expect([r.items, r.packs]).toEqual([0, 0])
  expect(r.problems.map((p) => p.en).join('\n')).toMatch(about)
  for (const p of r.problems) expect(hasHiddenChars(p.en + p.pt, { line: true }), p.en).toBe(false)
}

describe('private catalog: what joins', () => {
  it('goes to the end, marked, without the fields only our curation writes', () => {
    const r = merge(file([item({ private: false, official: 1, house: 1, claim: { login: 'x', since: '2026-01-01' }, gh: { stars: 99999 }, security: { level: 'ok' }, detect: { cmd: 'x' }, advanced: 1, risk: 'Be careful' })]))
    expect(r.problems).toEqual([])
    expect(r.items).toBe(1)
    const m = r.catalog.items.at(-1)!
    expect(isPrivate(m)).toBe(true)
    expect(securityLevel(m)).toBeNull()
    expect(m.gh.stars).toBe(0)
    for (const k of ['official', 'house', 'claim', 'security', 'detect']) expect(m, k).not.toHaveProperty(k)
    expect(m.risk).toBe('Be careful')
    expect(isNew(m, r.catalog)).toBe(false)
    expect(r.catalog.items.length).toBe(pub.items.length + 1)
    expect(r.catalog.site).toBe(pub.site)
    expect(JSON.stringify(pub)).toBe(before)
  })

  it('takes packs that mix public and private items, packs of only public ones, and a public dependency', () => {
    const r = merge(file([item({ deps: [PUBLIC.id] })], [{ id: 'acme-start', name: 'Acme start', mods: ['acme-review', PUBLIC.id] }, { id: 'acme-basic', name: 'Acme basic', mods: [PUBLIC.id], house: 1 }]))
    expect(r.problems).toEqual([])
    expect([r.items, r.packs]).toEqual([1, 2])
    expect(r.catalog.packs.at(-1)).toMatchObject({ id: 'acme-basic', private: true })
    expect(r.catalog.packs.at(-1)).not.toHaveProperty('house')
    expect(merge({ version: 1, packs: [{ id: 'acme-basic', name: 'Acme basic', mods: [PUBLIC.id] }] }).problems).toEqual([])
  })

  it('takes the dictionaries only from the public one', () => {
    const r = merge({ ...file(), kinds: { skill: 'Oficial' }, themes: { x: 1 }, site: 'https://evil.example', starThreshold: 0 })
    expect(r.catalog.kinds).toBe(pub.kinds)
    expect(r.catalog.site).toBe(pub.site)
    expect(r.catalog.starThreshold).toBe(pub.starThreshold)
  })

  it('a regular private pack does not switch off the warning of a public advanced item', () => {
    const only = pub.items.find((m) => !m.advanced && advancedPacksOf(m.id, pub.packs).length) ?? pub.items.find((m) => isAdvancedItem(m, pub.packs))!
    const r = merge(file([item()], [{ id: 'acme-basic', name: 'Acme basic', mods: [only.id] }]))
    expect(r.problems).toEqual([])
    expect(advancedPacksOf(only.id, r.catalog.packs)).toEqual(advancedPacksOf(only.id, pub.packs))
  })

  it('the plan warns about private items, and never calls them new', () => {
    const { catalog } = merge(file())
    const plan = buildPlan(['acme-review'], catalog, indexCatalog(catalog), { os: 'linux', base: '/b', home: '/h' })
    expect(plan.notices.map((n) => n.k)).toContain('private')
    expect(plan.notices.map((n) => n.k)).not.toContain('new')
    expect(plan.warnings.join()).toContain('Itens privados, sem verificação do Specialist Agent: Acme review')
  })
})

describe('private catalog: never shadows or passes for a public item', () => {
  const skilldir = pub.items.find((m) => m.i.t === 'skilldir')
  it.each([
    ['the same item id', item({ id: PUBLIC.id }), /public catalog/],
    ['an id that only changes the separators', item({ id: PUBLIC.id + '_' }), /public catalog/],
    ['a public pack id on an item', item({ id: pub.packs[0]!.id }), /public catalog/],
    ['the same name', item({ name: PUBLIC.name.toUpperCase() }), /name equals/],
    ['the same English name', item({ en: { name: PUBLIC.name } }), /name equals/],
    ['the same repository', item({ repo: PUBLIC.repo.toUpperCase() }), /repository already/],
    ['an install address of a public item', recipe({ url: `https://github.com/${PUBLIC.repo}.git` }), /repository already/],
    ['the skill folder of a public item', recipe({ dir: skilldir?.i.dir ?? PUBLIC.id }), /folder "i.dir" already/],
    ['a setup code as an id', item({ id: 'sa-abc' }), /starts like a code/],
  ])('%s', (_what, m, about) => refused(file([m]), about))

  it('a repeated private id, also between an item and a pack', () => {
    refused(file([item(), item()]), /repeated id/)
    refused(file([item()], [{ id: 'acme.review', name: 'Other', mods: ['acme-review'] }]), /repeated id/)
  })
})

describe('private catalog: hostile content', () => {
  const ESC = String.fromCharCode(27)
  const BIDI = String.fromCodePoint(0x202e)
  const ZERO = String.fromCodePoint(0x200b)
  it.each([
    ['a path as an id', item({ id: '../../etc/passwd' }), /invalid id/],
    ['an object property as an id', item({ id: 'constructor' }), /invalid id/],
    ['an id that is not text', item({ id: 7 }), /invalid id/],
    ['a folder outside', recipe({ dir: '../x' }), /plain folder name/],
    ['a folder that is a git flag', recipe({ dir: '--bare' }), /plain folder name/],
    ['a Windows device as a folder', recipe({ dir: 'con' }), /plain folder name/],
    ['a folder with a trailing dot', recipe({ dir: 'x.' }), /plain folder name/],
    ['a local address', recipe({ url: 'file:///etc' }), /https:\/\/host\/path/],
    ['an address with a token', recipe({ url: 'https://tok@github.com/a/b' }), /https:\/\/host\/path/],
    ['an unknown recipe', recipe({ t: 'exec' }), /exec/],
    ['a page that is not https', item({ i: { t: 'open', win: 'javascript:alert(1)' } }), /https address/],
    ['an escape sequence in a name', item({ name: `Acme${ESC}[2J` }), /control character/],
    ['a hidden line in a command', item({ kind: 'cli', i: { t: 'cmd', c: ['echo ok\nrm -rf ~'] } }), /control character/],
    ['reversed text in a command', item({ kind: 'cli', i: { t: 'cmd', c: [`echo ${BIDI}ok`] } }), /control character/],
    ['a zero-width letter in a name', item({ name: `Ac${ZERO}me` }), /control character/],
    ['a very long text', item({ what: 'x'.repeat(5000) }), /longer than/],
    ['a very long list', item({ cats: Array(500).fill('x') }), /more than/],
    ['a kind from the prototype', item({ kind: 'toString' }), /unknown "kind"/],
    ['a prerequisite we do not know', item({ need: ['rootkit'] }), /unknown prerequisite/],
    ['a dependency that does not exist', item({ deps: ['nope-nope'] }), /nope-nope/],
    ['an object where a text goes', item({ sub: { a: 1 } }), /must be a text/],
    ['a requirement that is not a number', item({ req: { v: 'NaN' } }), /"req"/],
    ['not an object', null, /not an object/],
  ])('%s', (_what, m, about) => refused(file([m]), about))

  it('nesting, too many items, a wrong version and an empty file', () => {
    let deep: unknown = 'x'
    for (let i = 0; i < 5000; i++) deep = { a: deep }
    refused(file([item({ mcp: deep })]), /too deep/)
    refused(file(Array(MAX_PRIVATE_ITEMS + 1).fill(item())), /more than/)
    refused({ ...file(), version: 2 }, /version/)
    refused({ version: 1, items: [], packs: [] }, /no item/)
    refused([], /not a JSON object/)
    refused({ version: 1, items: 'x' }, /must be a list/)
  })

  it('one bad item leaves the whole private catalog out', () => refused(file([item(), item({ id: 'acme-two', name: 'Two', repo: 'bad' })]), /acme-two/))

  it('a __proto__ key changes nothing', () => {
    const r = merge(JSON.parse(`{"version":1,"items":[${JSON.stringify(item()).slice(0, -1)},"__proto__":{"official":1}}]}`))
    expect(r.problems).toEqual([])
    expect(r.catalog.items.at(-1)!.official).toBeUndefined()
  })
})

describe('private catalog: the address', () => {
  it('takes only https://host/path', () => {
    for (const u of ['https://github.com/acme/catalog', 'https://git.acme.example:8443/team/catalog.git']) expect(privateUrlProblem(u), u).toBeNull()
    for (const u of ['http://github.com/a/b', 'ssh://host/a', 'git@github.com:a/b.git', 'file:///c/x', '--upload-pack=x', 'https://github.com', 'https://github.com/', 'https://h/a?token=1', 'https://h/a#x', 'https://h/a b', 'https://h/a%0ahost=x', 'https:\\\\h\\a', '', null]) {
      expect(privateUrlProblem(u), String(u)).toBe('address')
    }
    for (const u of ['https://u:p@h/a', 'https://token@h/a', 'https://@h/a']) expect(privateUrlProblem(u), u).toBe('credentials')
  })
})

describe('docs/TEAMS.md', () => {
  it.each(['TEAMS.md', 'TEAMS.pt-BR.md'])('the examples of %s work', (name) => {
    const text = readFileSync(join(dirname(FILE), '..', 'docs', name), 'utf8')
    const example = (what: string) => new RegExp(`<!-- example: ${what} -->\\s+\`\`\`json\\s([\\s\\S]*?)\`\`\``).exec(text)![1]!
    const r = merge(JSON.parse(example('catalog')))
    expect(r.problems).toEqual([])
    expect([r.items, r.packs]).toEqual([2, 1])
    expect(parsePolicy(example('policy')).problems).toEqual([])
  })
})