// The catalog as specialist-context reads it (docs/specs/planned/english-names.md R18, R20, R22). The catalog names its
// lists, its themes, the pack's theme, the advanced-use mark and the security seal in English; the pinned library (2.5.0)
// still reads `itens`, `pacotes`, `temas`, the pack's `tema`, the `avancado` of items and packs and the item's `seg`
// (`nivel`, `verificadoEm`, `achados[].nivel`, `revisado.nivel`, `commit`). This is the one place that hands the
// catalog to the library; it goes when a library release reads the English names and its exact version is pinned here.
import type { Catalog as LibraryCatalog } from 'specialist-context/browser'

/** The fields the library reads: the full catalog, or only the lists (the site's showcase passes those). */
type CatalogLike = { items?: readonly unknown[]; packs?: readonly unknown[]; themes?: unknown; [field: string]: unknown }

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object'

/** The library's advanced-use mark (`isAdvancedItem` of the library reads `avancado`), next to the English one. */
const withMark = (x: Record<string, unknown>): Record<string, unknown> => ('advanced' in x ? { ...x, avancado: x.advanced } : x)

/**
 * The seal under the names the library reads (`itemSeal`, the security report's date and findings, `analyzedCommit`):
 * the level, the date, each finding's level, the review's level and the commit.
 */
function librarySeal(s: Record<string, unknown>): Record<string, unknown> {
  const reviewed = isObject(s.reviewed) ? s.reviewed : null
  return {
    ...(s.commit !== undefined ? { commit: s.commit } : {}),
    ...(s.level !== undefined ? { nivel: s.level } : {}),
    ...(s.checkedAt !== undefined ? { verificadoEm: s.checkedAt } : {}),
    ...(Array.isArray(s.findings) ? { achados: s.findings.map((a) => (isObject(a) ? { ...a, nivel: a.level } : a)) } : {}),
    ...(reviewed ? { revisado: { ...reviewed, nivel: reviewed.level } } : {}),
  }
}

/** One item in the library's names: the advanced-use mark and the seal, next to the English fields. */
export function contextItem<T>(m: T): T {
  if (!isObject(m)) return m
  const marked = withMark(m)
  return (isObject(m.security) ? { ...marked, seg: librarySeal(m.security) } : marked) as T
}

/** The same catalog in the library's names, a shallow copy. Null and undefined pass through. */
export function contextCatalog(catalog: CatalogLike | null | undefined): LibraryCatalog | null | undefined {
  if (!catalog) return catalog
  const items = (catalog.items ?? []).map((m) => contextItem(m))
  const packs = (catalog.packs ?? []).map((p) => {
    if (!isObject(p)) return p
    const marked = withMark(p)
    return 'theme' in p ? { ...marked, tema: p.theme } : marked
  })
  return { ...catalog, itens: items, pacotes: packs, temas: catalog.themes } as unknown as LibraryCatalog
}
