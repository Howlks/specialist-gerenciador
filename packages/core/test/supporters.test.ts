import { describe, expect, it } from 'vitest'
import { readSupporters, supporterProblems, supporterUrl } from '../src/supporters.ts'

const TODAY = '2026-12-12'
const ok = { name: 'Ada', since: '2026-11', via: 'pix' }
const file = (...supporters: unknown[]) => ({ version: 1, supporters })

describe('supporters (site/supporters.md)', () => {
  it('R1: a good entry has no problem, with or without a link', () => {
    expect(supporterProblems(file(ok, { name: 'Bia', since: '2025-01', via: 'sponsors', url: 'https://bia.dev/' }), TODAY)).toEqual([])
    expect(supporterProblems(file(), TODAY)).toEqual([])
  })

  it('R1: the file shape', () => {
    expect(supporterProblems({ supporters: [] }, TODAY)).toHaveLength(1)
    expect(supporterProblems({ version: 1, supporters: {} }, TODAY)).toHaveLength(1)
    expect(supporterProblems(null, TODAY)).toHaveLength(1)
    expect(readSupporters({ version: 2, supporters: [ok] }, TODAY)).toEqual([])
  })

  it('R1: name, since and via', () => {
    const p = (e: unknown) => supporterProblems(file(e), TODAY)
    expect(p({ ...ok, name: '' })[0]).toContain('"name" is missing')
    expect(p({ ...ok, name: 'x'.repeat(61) })[0]).toContain('longer than 60')
    expect(p({ ...ok, name: 'a\u0007b' })[0]).toContain('control character')
    expect(p({ ...ok, since: '2026-13' })[0]).toContain('"since"')
    expect(p({ ...ok, since: '2023-12' })[0]).toContain('"since"')
    expect(p({ ...ok, since: '2027-01' })[0]).toContain('"since"')
    expect(p({ ...ok, since: '2026-12' })).toEqual([])
    expect(p({ ...ok, via: 'card' })[0]).toContain('"via"')
  })

  it('R1: only a plain https link', () => {
    expect(supporterUrl('https://example.org/me')).toBe('https://example.org/me')
    for (const bad of ['http://example.org', 'https://user:pw@example.org', 'https://localhost', 'https://example.org/a b', 'javascript:alert(1)', 'https://' + 'a'.repeat(300) + '.org', 'https://example.org.']) {
      expect(supporterUrl(bad)).toBe('')
    }
    expect(supporterProblems(file({ ...ok, url: 'http://example.org' }), TODAY)[0]).toContain('"url"')
  })

  it('R2: no other field, so an amount never goes in; no repeated name', () => {
    expect(supporterProblems(file({ ...ok, valor: 50 }), TODAY)[0]).toContain('"valor" is not a known field')
    expect(supporterProblems(file({ ...ok, amount: '10' }), TODAY)[0]).toContain('"amount"')
    expect(supporterProblems(file(ok, { ...ok, name: 'ADA' }), TODAY)).toEqual(['supporters[1]: "name" repeats an earlier entry'])
  })

  it('R3: the site keeps the entries that pass, trimmed, in order, without a repeated name', () => {
    const list = readSupporters(file({ name: '  Zé ', since: '2026-10', via: 'other' }, { ...ok, valor: 1 }, ok, { ...ok, name: 'ada' }, { ...ok, name: 'Cid', url: 'https://cid.dev' }), TODAY)
    expect(list).toEqual([
      { name: 'Zé', since: '2026-10', via: 'other' },
      { name: 'Ada', since: '2026-11', via: 'pix' },
      { name: 'Cid', url: 'https://cid.dev/', since: '2026-11', via: 'pix' },
    ])
  })
})
