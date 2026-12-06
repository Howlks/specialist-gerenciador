// An item's author claim: the shape the build accepts and the mark only after a merged change (author-claim R6, R7).
import { describe, expect, it } from 'vitest'
import { claimProblems, reviewedClaim } from '../src/claim.ts'

describe('claimProblems (R6)', () => {
  it('accepts a login and a day, with or without reviewedAt', () => {
    expect(claimProblems({ login: 'obra', since: '2026-12-01' })).toEqual([])
    expect(claimProblems({ login: 'Jesse-Vincent', since: '2026-12-01', reviewedAt: '2026-12-01' })).toEqual([])
    expect(claimProblems({ login: 'obra', since: '2026-12-01', reviewedAt: '2026-12-09' })).toEqual([])
  })

  it('names each bad field and each unknown key', () => {
    expect(claimProblems(null)).toEqual(['claim'])
    expect(claimProblems(['obra'])).toEqual(['claim'])
    expect(claimProblems({ login: '-obra', since: '2026-12-01' })).toEqual(['login'])
    expect(claimProblems({ login: 'obra', since: '01/12/2026' })).toEqual(['since'])
    expect(claimProblems({ login: 'obra', since: '2026-13-40' })).toEqual(['since'])
    expect(claimProblems({ login: 'obra', since: '2026-12-01', reviewedAt: '2026-11-30' })).toEqual(['reviewedAt'])
    expect(claimProblems({ login: 'obra', since: '2026-12-01', reviewedAt: 'ontem' })).toEqual(['reviewedAt'])
    expect(claimProblems({ login: 'obra', since: '2026-12-01', stars: 9000 })).toEqual(['key:stars'])
  })
})

describe('reviewedClaim (R7)', () => {
  it('only a valid claim with reviewedAt gives the mark', () => {
    expect(reviewedClaim({ claim: { login: 'obra', since: '2026-12-01', reviewedAt: '2026-12-05' } })).toEqual({ login: 'obra', reviewedAt: '2026-12-05' })
    expect(reviewedClaim({ claim: { login: 'obra', since: '2026-12-01' } })).toBeNull()
    expect(reviewedClaim({ claim: { login: 'obra', since: '2026-12-05', reviewedAt: '2026-12-01' } })).toBeNull()
    expect(reviewedClaim({ claim: { login: 'bad login', since: '2026-12-01', reviewedAt: '2026-12-05' } })).toBeNull()
    expect(reviewedClaim({})).toBeNull()
  })
})
