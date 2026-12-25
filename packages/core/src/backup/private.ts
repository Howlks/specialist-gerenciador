// What of the library is private (docs/specs/core/git-backup.md R20, manager/drive-backup-and-export.md R9a): an item of the person's or the team's private catalog
// never goes into a backup, in Git or in Drive, not even its name. Pure: the callers give the catalog.
import { createCatalogLinker, type CatalogLinker } from 'specialist-context/browser'
import { isPrivate } from '../private-catalog.ts'
import type { Catalog } from '../types.ts'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** The catalog's own link of an installed name to an item: the same one the context controller uses. */
export const linkerOf = (catalog: Pick<Catalog, 'items' | 'packs'> | null): CatalogLinker => createCatalogLinker(catalog as Parameters<typeof createCatalogLinker>[0])

const lastPart = (path: unknown) => (typeof path === 'string' ? (path.split(/[\\/]/).pop() ?? '').replace(/\.mdc?$/, '') : '')

/** The name a connector has in the AI's file: the last part of its key. */
const keyName = (lever: unknown) => (isObj(lever) && Array.isArray(lever.key) ? String(lever.key.at(-1) ?? '') : '')

/** The names it has in the AI: its own and the one of its file or folder there. */
export const namesInAi = (record: Obj): string[] => [String(record.name ?? ''), lastPart(isObj(record.lever) ? record.lever.path : null)].filter(Boolean)

/** The names a library record can be linked by: its own, the one of its file or folder and the one in the AI's file. */
export const namesOf = (record: Obj): string[] => [String(record.name ?? ''), lastPart(isObj(record.lever) ? record.lever.path : null), lastPart(record.storedPath), keyName(record.lever)].filter(Boolean)

/** An id and what comes after each `:` of it: `claude:skill:x` gives itself, `skill:x` and `x`. */
const parts = (entry: string): string[] => entry.split(':').map((_, i, all) => all.slice(i).join(':'))

export interface PrivateCheck {
  /** Why a record may not leave: it is of a `private` item, or linked to an id that is in no catalog here (`unknown`). */
  record: (record: Obj) => 'private' | 'unknown' | null
  /** An entry of a profile (an id or a name) that says a private item or pack. */
  entry: (entry: string) => boolean
  /** An id the public catalog has. */
  known: (id: string) => boolean
}

/**
 * `catalog` is the public one with the private one joined (`mergePrivateCatalog` marks its items). Without a catalog
 * nothing can be told public, so whatever is linked to a catalog id is unknown and stays here.
 */
export function privateCheck(catalog: Pick<Catalog, 'items' | 'packs' | 'newer'> | null): PrivateCheck {
  // An item only a newer app installs is still public (catalog-validate-download.md R26).
  const items = [...(catalog?.items ?? []), ...(catalog?.newer ?? [])]
  const known = new Set(items.filter((m) => !isPrivate(m)).map((m) => m.id))
  const ids = new Set([...items, ...(catalog?.packs ?? [])].filter(isPrivate).map((x) => x.id.toLowerCase()))
  // One linker per item: a single one answers nothing for a name two items share.
  const links = items.filter(isPrivate).map((m) => linkerOf({ items: [m], packs: [] }))
  const named = (name: string) => ids.has(name.toLowerCase()) || links.some((link) => link(name))
  return {
    known: (id) => known.has(id),
    entry: (entry) => parts(entry).some(named),
    record: (r) => {
      const id = typeof r.catalogId === 'string' ? r.catalogId : null
      if ((id !== null && named(id)) || namesOf(r).some(named)) return 'private'
      return id !== null && !known.has(id) ? 'unknown' : null
    },
  }
}

/** The key orders of the connector files (`file#mcpServers` to names), without the private names. */
export const publicKeyOrders = (v: unknown, check: PrivateCheck): unknown =>
  isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, names]) => [k, Array.isArray(names) ? names.filter((n) => !check.entry(String(n))) : names])) : v

/**
 * profiles.json without what names a private item: the pins, each profile's lists and tools, and a profile that carries a
 * private name. `text` is the same one when nothing had to go; null when it cannot be read and there may be something.
 */
export function publicProfiles(text: string, check: PrivateCheck): { text: string | null; removed: number } {
  let removed = 0
  const list = (v: unknown, out: (x: string) => boolean): unknown => {
    if (!Array.isArray(v)) return v
    const kept = v.filter((x) => typeof x !== 'string' || !out(x))
    removed += v.length - kept.length
    return kept
  }
  let data: unknown
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch {
    return { text: null, removed: 0 }
  }
  if (!isObj(data)) return { text: null, removed: 0 }
  const profiles: Obj = {}
  for (const [id, p] of Object.entries(isObj(data.profiles) ? data.profiles : {})) {
    if (check.entry(id) || (isObj(p) && typeof p.name === 'string' && check.entry(p.name))) {
      removed++
      continue
    }
    if (!isObj(p)) {
      profiles[id] = p
      continue
    }
    const next: Obj = { ...p }
    for (const k of ['include', 'exclude', 'keywords']) if (k in next) next[k] = list(next[k], check.entry)
    if ('catalogItems' in next) next.catalogItems = list(next.catalogItems, (x) => !check.known(x))
    if (isObj(next.tools)) {
      const tools = Object.entries(next.tools).filter(([name]) => !check.entry(name))
      removed += Object.keys(next.tools).length - tools.length
      next.tools = Object.fromEntries(tools)
    }
    profiles[id] = next
  }
  const pinned = list(data.pinned, check.entry)
  if (!removed) return { text, removed }
  return { text: `${JSON.stringify({ ...data, ...('pinned' in data ? { pinned } : {}), profiles }, null, 2)}\n`, removed }
}
