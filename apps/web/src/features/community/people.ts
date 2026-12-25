// The people of the community and what each one really has on the site (docs/specs/site/creator-page.md R9): the
// contributors the build read, plus the authors of the approved packs, profiles and tips. Nothing is guessed or ranked by a score:
// a person is here because something of theirs was merged or approved.
import type { CommunityTip } from '@specialist-agent/core/community-tips'
import type { SharedCommunityProfile } from '../profiles/data'
import type { CommunityPack } from './data'
import type { Contributor, ContributorRole } from './hub'

export interface Person {
  login: string
  avatar: string
  roles: ContributorRole[]
  packs: CommunityPack[]
  profiles: SharedCommunityProfile[]
  tips: CommunityTip[]
}

interface Work {
  packs: readonly CommunityPack[]
  profiles: readonly SharedCommunityProfile[]
  tips: readonly CommunityTip[]
}

/** The contributors in the build's order, then who has approved work and is not in that list; logins without case. */
export function communityPeople(contributors: readonly Contributor[] | null, { packs, profiles, tips }: Work): Person[] {
  const people = new Map<string, Person>()
  const of = (login: string, avatar: string, role: ContributorRole): Person | null => {
    if (!login) return null
    const key = login.toLowerCase()
    const p = people.get(key) ?? { login, avatar, roles: [], packs: [], profiles: [], tips: [] }
    if (!p.avatar) p.avatar = avatar
    if (!p.roles.includes(role)) p.roles.push(role)
    people.set(key, p)
    return p
  }
  for (const c of contributors ?? []) for (const r of c.roles) of(c.login, c.avatar, r)
  for (const p of packs) of(p.author.login, p.author.avatar, 'pack')?.packs.push(p)
  for (const p of profiles) of(p.author.login, p.author.avatar, 'profile')?.profiles.push(p)
  for (const t of tips) of(t.author, '', 'tip')?.tips.push(t)
  return [...people.values()]
}
