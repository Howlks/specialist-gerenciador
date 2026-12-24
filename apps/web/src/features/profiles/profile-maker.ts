// The rules of "Fazer o meu perfil" (docs/specs/site/profile-showcase.md R20): the items of My setup that a profile can
// hold, and the profile made from the choices. Pure: nothing is stored or sent.
import { AI_KINDS } from '@specialist-agent/core/ai-recipe'
import { encodeProfile, sharedProfileProblem, type SharedProfile } from '@specialist-agent/core/codes'
import { TAKEN_PROFILE_IDS } from '@specialist-agent/core/profile-showcase'
import type { Item } from '@/lib/catalog'
import { isBlocked, securityLevel } from '../security/security'

export type Place = 'enabled' | 'stashed' | 'out'

export interface MakerChoices {
  name: string
  note: string
  /** The words as typed, separated by commas or spaces. */
  words: string
  places: Readonly<Record<string, Place>>
}

/** The setup split in what a profile can hold (skills, connectors, plugins and mods) and what it cannot. */
export function makerItems(items: readonly Item[]): { usable: Item[]; left: Item[] } {
  const ok = (m: Item) => AI_KINDS.includes(m.kind) && securityLevel(m) !== 'risk' && !isBlocked(m)
  return { usable: items.filter(ok), left: items.filter((m) => !ok(m)) }
}

/** The profile's id, from its name: a-z, 0-9 and "-", up to 32, never a default profile's or a reserved word. */
export function profileIdOf(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 24)
    .replace(/^-+|-+$/g, '')
  if (!slug) return 'my-profile'
  return TAKEN_PROFILE_IDS.has(slug) ? `${slug}-mine` : slug
}

/** The words as the code takes them: lower case, one word each, up to 24 letters, without repeats, 60 at most. */
export const wordsOf = (text: string): string[] => [...new Set(text.toLowerCase().split(/[\s,;]+/).filter((w) => w && [...w].length <= 24))].slice(0, 60)

/** The profile of these choices, or null while something is missing. An item without a choice stays enabled. */
export function profileOf(choices: MakerChoices, usable: readonly Item[]): SharedProfile | null {
  const at = (place: Place) => usable.filter((m) => (choices.places[m.id] ?? 'enabled') === place).map((m) => m.id)
  const profile: SharedProfile = {
    version: 1,
    id: profileIdOf(choices.name),
    name: choices.name.trim(),
    note: choices.note.replace(/\s+/g, ' ').trim(),
    keywords: wordsOf(choices.words),
    categories: [],
    enabled: at('enabled'),
    stashed: at('stashed'),
  }
  return sharedProfileProblem(profile) ? null : profile
}

export const profileCodeOf = (profile: SharedProfile) => encodeProfile(profile)
