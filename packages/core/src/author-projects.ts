// What the site's account page shows an author (site/account-page.md R15 to R19): their catalog items, by approved claim
// or by repository owner, their approved community packs, and the public numbers of each project. Only the public catalog
// is read: nothing here asks GitHub, and the username is not checked to be the person's.
import { claimProblems } from './claim.ts'
import { GITHUB_LOGIN } from './community.ts'

/** A typed GitHub username, or '' when it is not one: spaces and one `@` in front are dropped (R15). */
export function readGitHubLogin(raw: unknown): string {
  const login = typeof raw === 'string' ? raw.trim().replace(/^@/, '') : ''
  return GITHUB_LOGIN.test(login) ? login : ''
}

/** Two GitHub logins are the same without regard to case, as GitHub treats them. */
export const sameLogin = (a: string, b: string): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase()

/** The owner of an `owner/name` repository: the part before the `/`. */
export const repoOwner = (repo: string): string => (repo.includes('/') ? repo.slice(0, repo.indexOf('/')) : '')

interface AuthorItem {
  repo: string
  claim?: unknown
}

interface AuthorPack {
  autor: { login: string }
}

export interface AuthorProjects<I, P> {
  /** Items whose valid claim has this login (R16). */
  claimed: I[]
  /** Items of this owner's repositories with no claim at all (R17). */
  unclaimed: I[]
  /** Approved community packs this login opened (R18). */
  packs: P[]
}

/**
 * An author's projects and packs, in catalog and file order. With a login that is not a GitHub login, every list is
 * empty. An item claimed by another login is in neither list.
 */
export function authorProjects<I extends AuthorItem, P extends AuthorPack>(login: string, items: readonly I[], packs: readonly P[]): AuthorProjects<I, P> {
  if (!GITHUB_LOGIN.test(login)) return { claimed: [], unclaimed: [], packs: [] }
  const claimLogin = (m: I) => (m.claim !== undefined && !claimProblems(m.claim).length ? (m.claim as { login: string }).login : '')
  return {
    claimed: items.filter((m) => sameLogin(claimLogin(m), login)),
    unclaimed: items.filter((m) => m.claim === undefined && sameLogin(repoOwner(m.repo), login)),
    packs: packs.filter((p) => sameLogin(p.autor.login, login)),
  }
}

/** The public numbers of a project; a field is absent when the catalog does not have it (R19). */
export interface ProjectNumbers {
  stars?: number
  /** Stars gained in the last weekly stats run; can be 0 or negative. */
  trending?: number
  contributors?: number
  /** Day of the last push, AAAA-MM-DD. */
  push?: string
  license?: string
  /** Only when the repository is archived. */
  archived?: true
}

const count = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0
const text = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''
/** GitHub's SPDX value for a license file it could not identify: not a license name, so it is left out like a missing one. */
const UNKNOWN_LICENSE = 'NOASSERTION'

/** The numbers of a catalog item, from `gh` and `trending` only: a missing or broken value is left out, never made 0. */
export function projectNumbers(item: { gh?: unknown; trending?: unknown }): ProjectNumbers {
  const gh = item.gh && typeof item.gh === 'object' ? (item.gh as Record<string, unknown>) : {}
  const n: ProjectNumbers = {}
  if (count(gh.estrelas)) n.stars = gh.estrelas
  if (typeof item.trending === 'number' && Number.isInteger(item.trending)) n.trending = item.trending
  if (count(gh.contribuidores)) n.contributors = gh.contribuidores
  if (text(gh.push)) n.push = gh.push
  if (text(gh.licenca) && gh.licenca !== UNKNOWN_LICENSE) n.license = gh.licenca
  if (gh.arquivado === true) n.archived = true
  return n
}
