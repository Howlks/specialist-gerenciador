// The community page's data: the GitHub Discussions categories and the contributors list (docs/specs/site/community-hub.md).

import { DISCUSSION_CATEGORIES } from '@specialist-agent/core/discussions'

/**
 * The links to the repository's Discussions categories, in the order the page shows them (R6): the category (its slug
 * comes from the build, `config.discussions`) and the screen text. `itemComments` keeps the giscus comments.
 */
export const DISCUSSION_LINKS = DISCUSSION_CATEGORIES.map((c) => ({ category: c.key, text: `hub.cat.${c.key}` as const }))

export const discussionsUrl = (repo: string, slug?: string) => `https://github.com/${repo}/discussions${slug ? `/categories/${slug}` : ''}`

/** What the person has in the project: merged code, or an approved pack, profile or tip. */
export const CONTRIBUTOR_ROLES = ['code', 'pack', 'profile', 'tip'] as const
export type ContributorRole = (typeof CONTRIBUTOR_ROLES)[number]
export interface Contributor {
  login: string
  avatar: string
  roles: ContributorRole[]
}

/** Checks the build list again (R9): null when it is missing, not a list or empty after the check. */
export function readContributors(raw: unknown): Contributor[] | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const out: Contributor[] = []
  for (const x of raw) {
    const c = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Contributor, unknown>>
    const login = typeof c.login === 'string' ? c.login : ''
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(login) || seen.has(login.toLowerCase())) continue
    const roles = (Array.isArray(c.roles) ? c.roles : []).filter((r, i, a): r is ContributorRole => CONTRIBUTOR_ROLES.includes(r as ContributorRole) && a.indexOf(r) === i)
    if (!roles.length) continue
    const avatar = typeof c.avatar === 'string' && /^https:\/\/avatars\.githubusercontent\.com\//.test(c.avatar) ? c.avatar : ''
    seen.add(login.toLowerCase())
    out.push({ login, avatar, roles })
    if (out.length === 100) break
  }
  return out.length ? out : null
}
