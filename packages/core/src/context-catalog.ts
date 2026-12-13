// The catalog as specialist-context reads it (docs/specs/planned/english-names.md R18, R20, R22, R23). The catalog names
// its lists, its themes, the pack's theme, the advanced-use mark and the security seal in English, with English values;
// the pinned library (2.5.0) still reads `itens`, `pacotes`, `temas`, the pack's `tema`, the `avancado` of items and
// packs, the item's `seg` (`nivel`, `verificadoEm`, `achados[].nivel`, `revisado.nivel`, `commit`), and the old category,
// theme and seal level ids (its default profiles match `codigo`, `jogos`, `midia`...; its seal is `atencao` or `risco`).
// This is the one place that hands the catalog to the library and reads its seal back; it goes when a library release
// reads the English names and its exact version is pinned here.
import type { Catalog as LibraryCatalog } from 'specialist-context/browser'

/** The fields the library reads: the full catalog, or only the lists (the site's showcase passes those). */
type CatalogLike = { items?: readonly unknown[]; packs?: readonly unknown[]; themes?: unknown; [field: string]: unknown }

/** The ids the library knows for the English category, theme and seal level ids. */
const LIBRARY_CATEGORIES: Readonly<Record<string, string>> = { code: 'codigo', games: 'jogos', captions: 'legenda', music: 'musica', voice: 'voz' }
const LIBRARY_THEMES: Readonly<Record<string, string>> = { games: 'jogos', media: 'midia', reverse: 'reversa' }
const LIBRARY_LEVELS: Readonly<Record<string, string>> = { warning: 'atencao', risk: 'risco' }

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object'
const toLibrary = (table: Readonly<Record<string, string>>, v: unknown) => (typeof v === 'string' && Object.hasOwn(table, v) ? table[v] : v)

/** A library seal in the catalog's values: `atencao` is `warning`, `risco` is `risk`, the others stay. */
export type CatalogSeal<T extends string> = T extends 'atencao' ? 'warning' : T extends 'risco' ? 'risk' : T

/** A seal the library gives back (`itemSeal`, a preview or report item's `seal`) in the catalog's English values. */
export function fromLibrarySeal<T extends string>(seal: T): CatalogSeal<T> {
  const back = Object.entries(LIBRARY_LEVELS).find(([, old]) => old === seal)
  return (back ? back[0] : seal) as CatalogSeal<T>
}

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
    ...(s.level !== undefined ? { nivel: toLibrary(LIBRARY_LEVELS, s.level) } : {}),
    ...(s.checkedAt !== undefined ? { verificadoEm: s.checkedAt } : {}),
    ...(Array.isArray(s.findings) ? { achados: s.findings.map((a) => (isObject(a) ? { ...a, nivel: toLibrary(LIBRARY_LEVELS, a.level) } : a)) } : {}),
    ...(reviewed ? { revisado: { ...reviewed, nivel: toLibrary(LIBRARY_LEVELS, reviewed.level) } } : {}),
  }
}

/** One item in the library's names: the advanced-use mark, the category ids and the seal, next to the English fields. */
export function contextItem<T>(m: T): T {
  if (!isObject(m)) return m
  const marked = withMark(m)
  const cats = Array.isArray(m.cats) ? { cats: m.cats.map((c) => toLibrary(LIBRARY_CATEGORIES, c)) } : {}
  return (isObject(m.security) ? { ...marked, ...cats, seg: librarySeal(m.security) } : { ...marked, ...cats }) as T
}

/** The same catalog in the library's names, a shallow copy. Null and undefined pass through. */
export function contextCatalog(catalog: CatalogLike | null | undefined): LibraryCatalog | null | undefined {
  if (!catalog) return catalog
  const items = (catalog.items ?? []).map((m) => contextItem(m))
  const packs = (catalog.packs ?? []).map((p) => {
    if (!isObject(p)) return p
    const marked = withMark(p)
    return 'theme' in p ? { ...marked, tema: toLibrary(LIBRARY_THEMES, p.theme) } : marked
  })
  const themes = isObject(catalog.themes) ? Object.fromEntries(Object.entries(catalog.themes).map(([id, name]) => [toLibrary(LIBRARY_THEMES, id), name])) : catalog.themes
  return { ...catalog, itens: items, pacotes: packs, temas: themes } as unknown as LibraryCatalog
}
