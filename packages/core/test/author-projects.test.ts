// An author's projects and packs on the site's account page (site/account-page.md R15 to R19): the username check, the
// items by claim and by repository owner, the community packs by author, and the public numbers.
import { describe, expect, it } from 'vitest'
import { authorProjects, projectNumbers, readGitHubLogin, repoOwner, sameLogin } from '../src/author-projects.ts'

const item = (id: string, repo: string, claim?: object) => ({ id, repo, ...(claim ? { claim } : {}) })
const pack = (numero: number, login: string) => ({ numero, autor: { login, avatar: '' } })

const ITEMS = [
  item('a', 'ana-dev/alpha', { login: 'Ana-Dev', since: '2026-11-01', reviewedAt: '2026-11-20' }),
  item('b', 'some-org/beta', { login: 'ana-dev', since: '2026-11-02' }),
  item('c', 'ANA-DEV/gamma'),
  item('d', 'ana-dev/delta', { login: 'bruno', since: '2026-11-03' }),
  item('e', 'bruno/epsilon'),
  item('f', 'ana-dev/zeta', { login: 'ana-dev', since: 'not a day' }),
]
const PACKS = [pack(9, 'ANA-dev'), pack(8, 'bruno'), pack(7, ''), pack(6, 'ana-dev')]

describe('the GitHub username (R15)', () => {
  it('keeps a GitHub login, drops spaces and one @, refuses anything else', () => {
    expect(readGitHubLogin('ana-dev')).toBe('ana-dev')
    expect(readGitHubLogin('  @Ana-Dev ')).toBe('Ana-Dev')
    for (const bad of ['', ' ', '-ana', 'ana dev', 'ana/dev', 'a'.repeat(40), '@@ana', 'https://github.com/ana', null, undefined, 42, {}]) expect(readGitHubLogin(bad)).toBe('')
  })

  it('compares logins without regard to case; an empty login matches nothing', () => {
    expect(sameLogin('Ana-Dev', 'ana-DEV')).toBe(true)
    expect(sameLogin('ana', 'anna')).toBe(false)
    expect(sameLogin('', '')).toBe(false)
    expect(repoOwner('ana-dev/alpha')).toBe('ana-dev')
    expect(repoOwner('nothing')).toBe('')
  })
})

describe('the author projects and packs (R16 to R18)', () => {
  it('claimed items by claim login, ignoring case, wherever the repository is', () => {
    expect(authorProjects('ana-dev', ITEMS, PACKS).claimed.map((m) => m.id)).toEqual(['a', 'b'])
    expect(authorProjects('ANA-DEV', ITEMS, PACKS).claimed.map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('unclaimed items of the owner only when they have no claim; one claimed by another login is in neither list', () => {
    const r = authorProjects('ana-dev', ITEMS, PACKS)
    expect(r.unclaimed.map((m) => m.id)).toEqual(['c'])
    expect([...r.claimed, ...r.unclaimed].map((m) => m.id)).not.toContain('d')
    // a broken claim is not a claim of this login, and the item still has a claim, so it is not offered either
    expect([...r.claimed, ...r.unclaimed].map((m) => m.id)).not.toContain('f')
    expect(authorProjects('bruno', ITEMS, PACKS).claimed.map((m) => m.id)).toEqual(['d'])
    expect(authorProjects('bruno', ITEMS, PACKS).unclaimed.map((m) => m.id)).toEqual(['e'])
  })

  it('community packs by author login, ignoring case, in file order; a pack with no login is nobody\'s', () => {
    expect(authorProjects('ana-dev', ITEMS, PACKS).packs.map((p) => p.numero)).toEqual([9, 6])
    expect(authorProjects('bruno', ITEMS, PACKS).packs.map((p) => p.numero)).toEqual([8])
  })

  it('a login that is not a GitHub login lists nothing', () => {
    expect(authorProjects('', ITEMS, PACKS)).toEqual({ claimed: [], unclaimed: [], packs: [] })
    expect(authorProjects('ana dev', ITEMS, PACKS)).toEqual({ claimed: [], unclaimed: [], packs: [] })
  })
})

describe('the public numbers of a project (R19)', () => {
  it('reads stars, the weekly gain with its sign, contributors, last push, license and archived', () => {
    const gh = { estrelas: 1234, contribuidores: 7, licenca: 'MIT', push: '2026-11-09', arquivado: true }
    expect(projectNumbers({ gh, trending: -3 })).toEqual({ stars: 1234, trending: -3, contributors: 7, push: '2026-11-09', license: 'MIT', archived: true })
    expect(projectNumbers({ gh: { estrelas: 0, contribuidores: 0 }, trending: 0 })).toEqual({ stars: 0, trending: 0, contributors: 0 })
  })

  it('a missing or broken value is left out, never made 0; not archived says nothing', () => {
    expect(projectNumbers({ gh: { estrelas: null, contribuidores: -1, licenca: null, push: null, arquivado: false } })).toEqual({})
    expect(projectNumbers({ gh: { estrelas: '12', contribuidores: 1.5, licenca: ' ', push: '' }, trending: 2.5 })).toEqual({})
    // GitHub's value for a license it could not identify is not a license name
    expect(projectNumbers({ gh: { estrelas: 3, licenca: 'NOASSERTION' } })).toEqual({ stars: 3 })
    expect(projectNumbers({})).toEqual({})
  })
})
