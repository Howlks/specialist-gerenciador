// The catalog as specialist-context reads it (docs/specs/planned/english-names.md R18). The catalog names its lists,
// its themes and the pack's theme in English; the pinned library (2.5.0) still reads `itens`, `pacotes`, `temas` and
// the pack's `tema`. This is the one place that hands the catalog to the library; it goes when a library release
// reads the English names and its exact version is pinned here.
import type { Catalog as LibraryCatalog } from 'specialist-context/browser'

/** The fields the library reads: the full catalog, or only the lists (the site's showcase passes those). */
type CatalogLike = { items?: readonly unknown[]; packs?: readonly unknown[]; themes?: unknown; [field: string]: unknown }

/** The same catalog in the library's names, a shallow copy. Null and undefined pass through. */
export function contextCatalog(catalog: CatalogLike | null | undefined): LibraryCatalog | null | undefined {
  if (!catalog) return catalog
  const packs = (catalog.packs ?? []).map((p) => (p && typeof p === 'object' && 'theme' in p ? { ...p, tema: (p as { theme?: unknown }).theme } : p))
  return { ...catalog, itens: catalog.items ?? [], pacotes: packs, temas: catalog.themes } as unknown as LibraryCatalog
}
