// What the account page shows, computed from the account state (docs/specs/site/account-page.md).
import { completePacks } from '@specialist-agent/core/catalog'
import type { Device, InstalledItem } from '@specialist-agent/sync/profile'
import { itemExists, PACKS, type Pack } from '@/lib/catalog'
import { setupCode } from '@/lib/codes'

/** The first sync of the session runs, or is about to, with nothing stored: the sections show loading, not empty (R5). */
export const firstSyncPending = (a: { syncing: boolean; active: boolean; lastSync: number; lastError: unknown }) =>
  a.syncing || (a.active && a.lastSync === 0 && !a.lastError)

/** A computer's installed items grouped by type, types and items in the order the manager listed them (R7). */
export function groupInstalled(d: Device): [string, InstalledItem[]][] {
  const groups = new Map<string, InstalledItem[]>()
  for (const x of Object.values(d.instalados)) groups.set(x.tipo, [...(groups.get(x.tipo) ?? []), x])
  return [...groups]
}

/** The ids of this site's catalog that a computer has installed, without repeats. */
export const catalogIdsOf = (d: Device): string[] => [...new Set(Object.values(d.instalados).flatMap((x) => (x.itemId && itemExists(x.itemId) ? [x.itemId] : [])))]

/** The setup code of a computer's catalog items, for the /pack?c= preview; empty with none (R8). */
export const deviceCode = (d: Device): string => {
  const ids = catalogIdsOf(d)
  return ids.length ? setupCode(ids) : ''
}

/** Each installed item counted once across computers: by catalog id when it has one, else by its key (R13). */
export function installedCount(devices: readonly Device[]): number {
  const seen = new Set<string>()
  for (const d of devices) for (const x of Object.values(d.instalados)) seen.add(x.itemId ? `id:${x.itemId}` : `key:${x.chave}`)
  return seen.size
}

/** The catalog ids installed on any of the computers, without repeats (my-setup.md R19). */
export const installedCatalogIds = (devices: readonly Device[]): string[] => [...new Set(devices.flatMap(catalogIdsOf))]

export interface CompletePack {
  pack: Pack
  /** In My setup. */
  inSetup: boolean
  /** The computers that have every item of the pack: the id keeps two computers with the same name apart. */
  on: { id: string; nome: string }[]
}

/** Catalog packs complete in My setup or on a computer, in catalog order (R11). */
export function packsComplete(setup: readonly string[], devices: readonly Device[], packs: readonly Pack[] = PACKS): CompletePack[] {
  const inSetup = new Set(completePacks(setup, packs).map((p) => p.id))
  const on = new Map<string, CompletePack['on']>()
  for (const d of devices) for (const p of completePacks(catalogIdsOf(d), packs)) on.set(p.id, [...(on.get(p.id) ?? []), { id: d.id, nome: d.nome }])
  return packs.filter((p) => inSetup.has(p.id) || on.has(p.id)).map((pack) => ({ pack, inSetup: inSetup.has(pack.id), on: on.get(pack.id) ?? [] }))
}
