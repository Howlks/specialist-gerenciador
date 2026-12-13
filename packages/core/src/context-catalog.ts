// The catalog as specialist-context reads it (docs/specs/planned/english-names.md R18, R20). The catalog names its
// lists, its themes, the pack's theme and the advanced-use mark in English; the pinned library (2.5.0) still reads
// `itens`, `pacotes`, `temas`, the pack's `tema` and the `avancado` of items and packs. This is the one place that
// hands the catalog to the library; it goes when a library release reads the English names and its exact version is
// pinned here.
import type { Catalog as LibraryCatalog } from 'specialist-context/browser'

/** The fields the library reads: the full catalog, or only the lists (the site's showcase passes those). */
type CatalogLike = { items?: readonly unknown[]; packs?: readonly unknown[]; themes?: unknown; [field: string]: unknown }

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object'

/** The library's advanced-use mark (`isAdvancedItem` of the library reads `avancado`), next to the English one. */
const withMark = (x: Record<string, unknown>): Record<string, unknown> => ('advanced' in x ? { ...x, avancado: x.advanced } : x)

/** The same catalog in the library's names, a shallow copy. Null and undefined pass through. */
export function contextCatalog(catalog: CatalogLike | null | undefined): LibraryCatalog | null | undefined {
  if (!catalog) return catalog
  const items = (catalog.items ?? []).map((m) => (isObject(m) ? withMark(m) : m))
  const packs = (catalog.packs ?? []).map((p) => {
    if (!isObject(p)) return p
    const marked = withMark(p)
    return 'theme' in p ? { ...marked, tema: p.theme } : marked
  })
  return { ...catalog, itens: items, pacotes: packs, temas: catalog.themes } as unknown as LibraryCatalog
}
