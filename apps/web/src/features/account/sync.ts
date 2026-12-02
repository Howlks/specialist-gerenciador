// This browser's setup merged with the Drive profile: the last change wins, item by item
// (rules of the sync package). The profile from the last sync is stored here to show the
// computers even after the 1-hour access expires.
import { withSetup, devices, chosenIds, installedByItem, normalizeProfile, emptyProfile, type Profile } from '@specialist-agent/sync/profile'
import { itemExists } from '@/lib/catalog'
import { readJSON, writeJSON } from '@/lib/storage'

const PROFILE_KEY = 'sa-perfil'

export function storedProfile(): Profile | null {
  const raw = readJSON(PROFILE_KEY)
  return raw ? normalizeProfile(raw) : null
}

export function saveProfile(p: Profile | null): void {
  if (p) writeJSON(PROFILE_KEY, p)
  else {
    try {
      globalThis.localStorage?.removeItem(PROFILE_KEY)
    } catch {
      // no storage
    }
  }
}

/** The profile that goes to Drive: the last synced one with this browser's current setup on top. */
export const localProfile = (last: Profile | null, setup: readonly string[], now = new Date()) => withSetup(last ?? emptyProfile(now), setup, now)

/** The setup that stays in this browser after the merge: the profile's picks that exist in the catalog. */
export const profileSetup = (p: Profile) => chosenIds(p).filter(itemExists)

export const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Names of the computers that have each item installed. */
export function computersByItem(p: Profile | null): Map<string, string[]> {
  const map = new Map<string, string[]>()
  if (!p) return map
  for (const [id, list] of installedByItem(p)) map.set(id, list.map((d) => d.nome))
  return map
}

export const computers = (p: Profile | null) => (p ? devices(p) : [])
