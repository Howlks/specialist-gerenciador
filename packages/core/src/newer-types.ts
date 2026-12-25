// Items whose way to install this version does not know: a catalog made for a newer app (core/catalog-validate-download.md
// R24 to R27). They leave the lists, so nothing can plan or run them, and stay aside in `catalog.newer`, so what is
// already installed is still recognized, judged by the policies and removed.
import { INSTALL_TYPES } from './catalog.ts'
import type { Catalog, CatalogItem, InstallSpec, InstallType, Pack } from './types.ts'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')

/** How a type is written. Anything else (another case, a space, not a text) is a broken item, never a newer type. */
const TYPE_RE = /^[a-z][a-z0-9-]{1,31}$/

/** The item has a well-written `i.t` that this version does not know. */
export const hasNewerType = (m: unknown): boolean =>
  isObj(m) && isObj(m.i) && typeof m.i.t === 'string' && TYPE_RE.test(m.i.t) && !INSTALL_TYPES.includes(m.i.t as InstallType)

/** A plain folder name and an https address, as every known type asks for: the rest of a newer spec is not read. */
const plainDir = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._-]+$/.test(v) && v !== '.' && v !== '..'
const httpsUrl = (v: unknown): v is string => typeof v === 'string' && URL.canParse(v) && new URL(v).protocol === 'https:'

/** Only what recognizes an install or its owner, under a type that has no command to run. */
function inert(i: Obj): InstallSpec {
  return {
    t: 'info',
    msg: '',
    ...(texts(i.c) ? { c: i.c } : {}),
    ...(texts(i.all) ? { all: i.all } : {}),
    ...(httpsUrl(i.url) ? { url: i.url } : {}),
    ...(plainDir(i.dir) ? { dir: i.dir } : {}),
  }
}

/** Takes out the fields only this file writes, so that a catalog cannot bring them. */
export function clearNewerMarks(data: unknown): void {
  if (!isObj(data)) return
  delete data.newer
  for (const m of Array.isArray(data.items) ? data.items : []) {
    if (!isObj(m)) continue
    delete m.newer
    delete m.needsNewer
  }
}

/**
 * The items and packs without the references to the `gone` ones. An item that depends on one of them, directly or not,
 * stays in the list with `needsNewer`, and the plan skips it. A pack left with no item goes away.
 */
export function withoutReferences<I extends CatalogItem>(items: readonly I[], packs: readonly Pack[], gone: readonly CatalogItem[], others: readonly CatalogItem[] = []): { items: I[]; packs: Pack[] } {
  const goneById = new Map(gone.map((m) => [m.id, m]))
  const all = new Map([...others, ...items].map((m) => [m.id, m]))
  /** The names of the gone items this one needs, through any number of dependencies. */
  const needs = (id: string, seen: Set<string>): string[] => {
    if (seen.has(id)) return []
    seen.add(id)
    if (goneById.has(id)) return [goneById.get(id)!.name]
    const m = all.get(id)
    return m ? [...(m.needsNewer ?? []), ...(m.deps ?? []).flatMap((d) => needs(d, seen))] : []
  }
  const requirement = (m: I): I['req'] => {
    let req = m.req
    // The requirement is the one of a gone item: takes its numbers.
    for (let n = 0; req?.from && goneById.has(req.from) && n < 10; n++) req = goneById.get(req.from)!.req ?? {}
    if (!req?.from || !goneById.has(req.from)) return req
    const { from: _from, ...rest } = req
    return rest
  }
  return {
    items: items.map((m) => {
      const missing = [...new Set(needs(m.id, new Set()))]
      const equivalents = m.equivalents?.filter((id) => !goneById.has(id))
      const { equivalents: _equivalents, ...rest } = m
      return {
        ...rest,
        ...(m.deps ? { deps: m.deps.filter((d) => !goneById.has(d)) } : {}),
        ...(m.req ? { req: requirement(m) } : {}),
        ...(equivalents?.length ? { equivalents } : {}),
        ...(missing.length ? { needsNewer: missing } : {}),
      } as I
    }),
    packs: packs.flatMap((p) => {
      const mods = p.mods.filter((id) => !goneById.has(id))
      return mods.length ? [{ ...p, mods }] : []
    }),
  }
}

/**
 * A validated catalog without the items of a newer type, which go to `newer`. `known` is the catalog the app already has:
 * the way it installed an item is what recognizes that install now.
 */
export function setNewerAside(cat: Catalog, known: Catalog | null): Catalog {
  const gone = cat.items.filter(hasNewerType)
  if (!gone.length) return cat
  const before = new Map([...(known?.newer ?? []), ...(known?.items ?? [])].map((m) => [m.id, m.i]))
  return {
    ...cat,
    ...withoutReferences(cat.items.filter((m) => !hasNewerType(m)), cat.packs, gone),
    newer: gone.map((m) => ({ ...m, i: before.get(m.id) ?? inert(m.i as unknown as Obj), newer: true })),
  }
}

/** The catalog with the items set aside, to recognize and to judge what is installed. Never to install, plan or suggest. */
export const withNewer = <C extends Catalog>(cat: C): C => (cat.newer?.length ? { ...cat, items: [...cat.items, ...cat.newer] } : cat)

/** How many items need a newer app, in both languages; null when there is none. */
export function newerNote(cat: Pick<Catalog, 'newer'>): { pt: string; en: string } | null {
  const n = cat.newer?.length ?? 0
  if (!n) return null
  return n === 1
    ? { pt: '1 item do catálogo precisa de uma versão mais nova do app e não aparece aqui.', en: '1 catalog item needs a newer version of the app and is not shown here.' }
    : { pt: `${n} itens do catálogo precisam de uma versão mais nova do app e não aparecem aqui.`, en: `${n} catalog items need a newer version of the app and are not shown here.` }
}
