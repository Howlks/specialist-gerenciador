// An item's author claim (operations/author-claim.md): the shape of `claim` in the catalog, checked by the build, and the
// mark the site shows only after curation merged a change the author proposed.
import { GITHUB_LOGIN } from './community.ts'

/** `claim` on a catalog item: who claimed it, since when, and when curation merged a change the author proposed. */
export interface ItemClaim {
  login: string
  /** AAAA-MM-DD, the approval day. */
  since: string
  /** AAAA-MM-DD, the merge day of a description, link or video change the author proposed. */
  reviewedAt?: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const isDay = (x: unknown): x is string => typeof x === 'string' && DAY.test(x) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`))

/** What is wrong with a `claim` value: the names of the bad fields (`login`, `since`, `reviewedAt`) or `key:<name>` for an unknown one. Empty when it is right. */
export function claimProblems(claim: unknown): string[] {
  if (!claim || typeof claim !== 'object' || Array.isArray(claim)) return ['claim']
  const c = claim as Record<string, unknown>
  const problems: string[] = []
  if (typeof c.login !== 'string' || !GITHUB_LOGIN.test(c.login)) problems.push('login')
  if (!isDay(c.since)) problems.push('since')
  if (c.reviewedAt !== undefined && (!isDay(c.reviewedAt) || (isDay(c.since) && c.reviewedAt < c.since))) problems.push('reviewedAt')
  for (const k of Object.keys(c)) if (!['login', 'since', 'reviewedAt'].includes(k)) problems.push(`key:${k}`)
  return problems
}

/**
 * The author mark of an item: the login and the review day, only for a valid claim that has `reviewedAt`. An approved
 * claim without a merged change from the author shows nothing (author-claim R7).
 */
export function reviewedClaim(item: { claim?: unknown }): { login: string; reviewedAt: string } | null {
  const c = item.claim
  if (claimProblems(c).length) return null
  const { login, reviewedAt } = c as ItemClaim
  return reviewedAt ? { login, reviewedAt } : null
}
