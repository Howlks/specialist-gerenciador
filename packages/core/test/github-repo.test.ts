// The product repository and its counts: one rule for the data build, the agent's feed filter and the window (manager/community.md R10, R11).
import { describe, expect, it } from 'vitest'
import { GITHUB_REPO, PRODUCT_REPO, readGithubCounts, wholeCount } from '../src/github-repo.ts'

describe('GitHub repository counts', () => {
  it('keeps an owner/name repo with whole counts of 0 or more, and turns any other count into null', () => {
    expect(GITHUB_REPO.test(PRODUCT_REPO)).toBe(true)
    expect(readGithubCounts({ repo: PRODUCT_REPO, stars: 1234, forks: 0 })).toEqual({ repo: PRODUCT_REPO, stars: 1234, forks: 0 })
    expect(readGithubCounts({ repo: PRODUCT_REPO, stars: -1, forks: '5' })).toEqual({ repo: PRODUCT_REPO, stars: null, forks: null })
    expect(readGithubCounts({ repo: PRODUCT_REPO, stars: 1.5 })).toEqual({ repo: PRODUCT_REPO, stars: null, forks: null })
    for (const v of [0, 7]) expect(wholeCount(v)).toBe(v)
    for (const v of [-1, 1.5, '3', null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) expect(wholeCount(v)).toBeNull()
  })

  it('refuses a repo that is not owner/name', () => {
    for (const raw of [null, undefined, 'Howlks/specialist-gerenciador', [], {}, { repo: 'javascript:alert(1)' }, { repo: 'evil.example/x/y' }, { repo: '-x/y' }, { repo: 'x/' }, { repo: 7 }])
      expect(readGithubCounts(raw), JSON.stringify(raw)).toBeNull()
  })
})
