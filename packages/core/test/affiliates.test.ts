// The recommended products and their affiliate programs (docs/specs/site/recommended.md): the rule and the real file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { affiliateProblems, affiliateUrl, cloudOffer, readRecommendations, relatesTo } from '../src/affiliates.ts'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const real = read('data/affiliates.json')
const catalog = read('data/catalog.json')
const ids = { items: new Set<string>(catalog.items.map((m: { id: string }) => m.id)), packs: new Set<string>(catalog.packs.map((p: { id: string }) => p.id)), categories: new Set(Object.keys(catalog.categories)) }

const pair = (x: string) => ({ pt: `${x} pt`, en: `${x} en` })
const program = (over: object = {}) => ({ id: 'acme', name: 'Acme', site: 'https://acme.example', signup: 'https://acme.example/join', link: 'https://acme.example/?ref={id}', affiliateId: '', status: 'open', commission: '10%', countries: 'Any', source: 'https://acme.example/terms', checkedAt: '2026-12-24', notes: [], ...over })
const product = (over: object = {}) => ({ id: 'acme-gpu', name: 'Acme GPU', need: 'cloud-gpu', program: 'acme', url: 'https://acme.example/gpu', what: pair('what'), who: pair('who'), why: pair('why'), watch: pair('watch'), when: 'always', withoutId: 'plain', ...over })
const file = (programs: object[], products: object[]) => ({ version: 1, programs, needs: [{ id: 'cloud-gpu', name: pair('GPU'), intro: pair('intro'), free: [] }], products })
const one = (p: object, q: object = {}) => readRecommendations(file([program(p)], [product(q)])).products[0]

describe('the real file', () => {
  it('has no problem against the real catalog (R1, R2)', () => {
    expect(affiliateProblems(real, ids)).toEqual([])
  })
  it('a program with an empty id gives no affiliate link, and one with an id does (R3)', () => {
    const empty = new Set(real.programs.filter((p: { affiliateId: string }) => !p.affiliateId).map((p: { id: string }) => p.id))
    for (const p of readRecommendations(real).products) expect([p.id, p.affiliate]).toEqual([p.id, !empty.has(p.program)])
  })
  it('every filled in program gives its products an address with the id', () => {
    const filled = { ...real, programs: real.programs.map((p: { link: string }) => ({ ...p, affiliateId: p.link === '{id}' ? 'https://partner.example/mine' : 'mycode-20' })) }
    expect(affiliateProblems(filled, ids)).toEqual([])
    const { products } = readRecommendations(filled)
    expect(products).toHaveLength(real.products.length)
    for (const p of products) expect(p.affiliate && /mine$|mycode-20/.test(p.url), p.id).toBe(true)
    expect(products.find((p) => p.id === 'ssd-amazon-br')?.url).toBe('https://www.amazon.com.br/s?k=ssd+nvme+2tb&tag=mycode-20')
    expect(cloudOffer(filled)).toEqual({ name: 'Runpod', url: 'https://runpod.io?ref=mycode-20' })
  })
})

describe('the affiliate address (R3)', () => {
  it('fills the template, adds the parameter or uses the whole link', () => {
    expect(affiliateUrl(program({ affiliateId: 'abc' }), 'https://acme.example/gpu')).toBe('https://acme.example/?ref=abc')
    expect(affiliateUrl(program({ link: '?tag={id}', affiliateId: 'abc-20' }), 'https://acme.example/s?k=a+b')).toBe('https://acme.example/s?k=a+b&tag=abc-20')
    expect(affiliateUrl(program({ link: '{id}', affiliateId: 'https://go.example/x' }), 'https://acme.example/gpu')).toBe('https://go.example/x')
  })
  it.each([{}, { affiliateId: '  ' }, { affiliateId: 'abc', status: 'closed' }, { affiliateId: 'a b' }, { link: '{id}', affiliateId: 'abc' }, { link: '{id}', affiliateId: 'http://go.example/x' }, { link: 'https://acme.example/', affiliateId: 'abc' }])('none for %j', (over) => {
    expect(affiliateUrl(program(over), 'https://acme.example/gpu')).toBe('')
  })
  it('without an id: the plain address, or nothing when the product hides', () => {
    expect(one({})).toMatchObject({ url: 'https://acme.example/gpu', affiliate: false })
    expect(one({}, { withoutId: 'hide' })).toBeUndefined()
    expect(one({ affiliateId: 'abc' }, { withoutId: 'hide' })).toMatchObject({ affiliate: true })
  })
  it('the address of one item carries the id only in a parameter program, and never loses it', () => {
    const itemUrl = 'https://acme.example/s?k={vram}GB'
    expect(one({ link: '?tag={id}', affiliateId: 'abc-20' }, { itemUrl })?.itemUrl).toBe('https://acme.example/s?k={vram}GB&tag=abc-20')
    expect(one({ affiliateId: 'abc' }, { itemUrl })?.itemUrl).toBe('')
    expect(one({}, { itemUrl })?.itemUrl).toBe(itemUrl)
  })
})

describe('the order and the offer', () => {
  it('is by name, whatever pays (R5)', () => {
    const data = file([program({ affiliateId: 'abc' }), program({ id: 'free', name: 'Free' })], [product({ id: 'z', name: 'Zeta' }), product({ id: 'b', name: 'beta', program: 'free' }), product({ id: 'a', name: 'Alpha' })])
    expect(readRecommendations(data).products.map((p) => p.name)).toEqual(['Alpha', 'beta', 'Zeta'])
  })
  it('the manager gets a cloud GPU only with an affiliate link (R10)', () => {
    expect(cloudOffer(file([program()], [product()]))).toEqual({ name: '', url: '' })
    expect(cloudOffer(undefined)).toEqual({ name: '', url: '' })
    expect(cloudOffer(file([program({ affiliateId: 'abc' })], [product()]))).toEqual({ name: 'Acme GPU', url: 'https://acme.example/?ref=abc' })
  })
})

describe('relatesTo (R7)', () => {
  const item = { id: 'comfyui', cats: ['img'], req: { r: 12 } }
  it('by id, by category or by GPU memory; "wont-run" only when it runs badly', () => {
    expect(relatesTo(one({}, { items: ['comfyui'] })!, item, false)).toBe(true)
    expect(relatesTo(one({}, { categories: ['img'] })!, item, false)).toBe(true)
    expect(relatesTo(one({}, { vram: 12 })!, item, false)).toBe(true)
    expect(relatesTo(one({}, { vram: 16 })!, item, false)).toBe(false)
    expect(relatesTo(one({})!, item, true)).toBe(false)
    expect(relatesTo(one({}, { vram: 4, when: 'wont-run' })!, item, false)).toBe(false)
    expect(relatesTo(one({}, { vram: 4, when: 'wont-run' })!, item, true)).toBe(true)
    expect(relatesTo(one({}, { vram: 4, when: 'wont-run' })!, { id: 'n8n', req: {} }, true)).toBe(false)
  })
})

describe('affiliateProblems (R2)', () => {
  const problems = (p: object, q: object = {}) => affiliateProblems(file([program(p)], [product(q)]), ids)
  it('a good file has none', () => expect(problems({})).toEqual([]))
  it.each([
    [{ affiliateId: 'https://acme.example/?ref=abc' }, {}, /only the code, not the whole link/],
    [{ link: '{id}', affiliateId: 'abc' }, {}, /the whole https link/],
    [{ link: '{id}', affiliateId: 'https://acme.example/join' }, {}, /not your own link/],
    [{ affiliateId: ' abc' }, {}, /has a space/],
    [{ affiliateId: undefined }, {}, /"affiliateId" must be a text/],
    [{ link: 'https://acme.example/' }, {}, /"link" must be/],
    [{ source: 'http://acme.example' }, {}, /"source" must be an https address/],
    [{ checkedAt: '2026-02-31' }, {}, /"checkedAt" must be a day/],
    [{ status: 'on' }, {}, /"status"/],
    [{ commission: '' }, {}, /"commission" is missing/],
    [{}, { price: 'R$ 10' }, /product acme-gpu: unknown field "price"/],
    [{}, { program: 'other' }, /"program" is not a program/],
    [{}, { need: 'other' }, /"need" is not a need/],
    [{}, { why: { pt: 'x', en: '' } }, /"why" needs a text/],
    [{}, { items: ['nobody-here'] }, /"items" cites "nobody-here", which is not an item/],
    [{}, { packs: ['nobody-here'] }, /which is not a pack/],
    [{}, { categories: ['nobody-here'] }, /which is not a category/],
    [{}, { when: 'never' }, /"when"/],
    [{}, { withoutId: 'ad' }, /"withoutId"/],
    [{}, { itemUrl: 'https://acme.example' }, /"itemUrl"/],
    [{}, { vram: 0 }, /"vram"/],
    [{}, { url: 'javascript:alert(1)' }, /"url" must be an https address/],
  ])('%j %j', (p, q, message) => {
    expect(problems(p, q).join('\n')).toMatch(message)
  })
  it('a repeated id and a wrong shape', () => {
    expect(affiliateProblems(file([program(), program()], []), ids)).toEqual(['program acme: repeated id'])
    expect(affiliateProblems({ version: 1 }, ids)).toHaveLength(1)
  })
})
