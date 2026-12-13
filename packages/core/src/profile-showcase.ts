// The profile showcase (docs/specs/planned/profile-showcase.md): the curated profiles of data/profiles.json, the
// check the data build and the site both run on them, and the preview of a profile. The preview, the seal and the
// token weight are the library's own (specialist-context/browser, pinned in package.json), so the site shows what
// `profile import` shows. Pure: it runs in the browser and in Node.
import {
  DEFAULT_PROFILE_IDS,
  PROFILE_ALIASES,
  RESERVED_PROFILE_IDS,
  catalogLookup,
  itemSeal,
  profilePreview as libraryPreview,
  type Catalog,
  type PreviewItem as LibraryPreviewItem,
  type ProfilePreview as LibraryPreview,
  type Seal,
} from 'specialist-context/browser'
import { AI_KINDS } from './ai-recipe.ts'
import { decodeProfile, encodeProfile, type SharedProfile } from './codes.ts'
import { contextCatalog, fromLibrarySeal, type CatalogSeal } from './context-catalog.ts'

export type { Seal }

/** A preview item with its seal in the catalog's values (`warning`, `risk`). */
export type PreviewItem = Omit<LibraryPreviewItem, 'seal'> & { seal: CatalogSeal<Seal> }
/** The library's preview with every seal in the catalog's values. */
export type ProfilePreview = Omit<LibraryPreview, 'enabled' | 'dependencies' | 'stashed' | 'seals'> & {
  enabled: PreviewItem[]
  dependencies: PreviewItem[]
  stashed: PreviewItem[]
  seals: Record<CatalogSeal<Seal>, number>
}

/** The tasks of the showcase, in chip order (R1). */
export const PROFILE_TASKS = ['web', 'video', 'games', 'data', 'writing'] as const
export type ProfileTask = (typeof PROFILE_TASKS)[number]
export const isProfileTask = (v: unknown): v is ProfileTask => PROFILE_TASKS.includes(v as ProfileTask)

/** A curated profile: the `SAP-` content plus its task and the English name and note (R1). */
export interface CuratedProfile extends SharedProfile {
  task: ProfileTask
  en: { name: string; note: string }
}

/** A curated profile ready for a card: the profile and its `SAP-` code. */
export interface ShowcaseProfile extends CuratedProfile {
  code: string
}

/** The catalog fields the showcase reads; the site's public catalog and the library's `Catalog` both fit. */
export type ShowcaseCatalog = Catalog | { items: readonly unknown[]; packs: readonly unknown[] } | null | undefined
const asCatalog = (c: ShowcaseCatalog): Catalog | null | undefined => contextCatalog(c)

/** Ids a curated profile can never take: the default profiles, their English aliases and the reserved words (R2). */
export const TAKEN_PROFILE_IDS: ReadonlySet<string> = new Set([...DEFAULT_PROFILE_IDS, ...Object.keys(PROFILE_ALIASES), ...RESERVED_PROFILE_IDS])

const letters = (v: unknown) => (typeof v === 'string' ? [...v.trim()].length : 0)
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The SharedProfile part of a curated profile, in the code's key order (task and en stay out of the code). */
function sharedPart(p: Record<string, unknown>): SharedProfile {
  return {
    versao: 1,
    id: p.id as string,
    nome: p.nome as string,
    nota: p.nota as string,
    palavras: p.palavras as string[],
    categorias: p.categorias as string[],
    ligados: p.ligados as string[],
    guardados: p.guardados as string[],
  }
}

/** The problems of one profile against the catalog, each naming the profile (R2). `seen` collects the ids. */
function problemsOf(p: unknown, index: number, catalog: ShowcaseCatalog, seen: Set<string>): string[] {
  if (!isObject(p)) return [`profiles[${index}]: not an object`]
  const name = typeof p.id === 'string' && p.id ? p.id : `profiles[${index}]`
  const out: string[] = []
  let decoded: ReturnType<typeof decodeProfile> = { error: 'shape' }
  try {
    decoded = decodeProfile(encodeProfile(sharedPart(p)))
  } catch {
    // a field of the wrong type: the code cannot even be built
  }
  if ('error' in decoded) out.push(`${name}: not a valid SAP- profile (the limits of core/shared-profiles.md R3)`)
  if (!isProfileTask(p.task)) out.push(`${name}: task "${String(p.task)}" is not one of ${PROFILE_TASKS.join(', ')}`)
  const en = isObject(p.en) ? p.en : {}
  if (letters(en.name) < 1 || letters(en.name) > 40) out.push(`${name}: en.name must have 1 to 40 letters`)
  if (letters(en.note) < 1 || letters(en.note) > 280) out.push(`${name}: en.note must have 1 to 280 letters`)
  if (typeof p.id === 'string') {
    if (seen.has(p.id)) out.push(`${name}: the id repeats`)
    if (TAKEN_PROFILE_IDS.has(p.id)) out.push(`${name}: the id is a default profile's, an alias or a reserved word`)
    seen.add(p.id)
  }
  const find = catalogLookup(asCatalog(catalog))
  const ids = [...(Array.isArray(p.ligados) ? p.ligados : []), ...(Array.isArray(p.guardados) ? p.guardados : [])]
  for (const id of ids) {
    const m = find(String(id))
    const refused = refusedItem(String(id), find)
    if (refused === 'missing') out.push(`${name}: item "${String(id)}" is not in the catalog`)
    else if (refused === 'program') out.push(`${name}: item "${id}" is a program (${String(m?.kind)}), which a profile cannot enable or stash`)
    else if (m && fromLibrarySeal(itemSeal(m)) === 'risk') out.push(`${name}: item "${id}" has the seal risk`)
  }
  return out
}

/** Why `profile import` refuses an item id: not in the catalog, or a program (core/shared-profiles.md R12). */
function refusedItem(id: string, find: ReturnType<typeof catalogLookup>): 'missing' | 'program' | null {
  const m = find(id)
  if (!m || m.id !== id) return 'missing'
  return AI_KINDS.includes(String(m.kind)) ? null : 'program'
}

/**
 * The ids of a received profile that `profile import` would refuse: outside the catalog or a program (`app`, `cli`,
 * `lib`). The paste field shows `import.bad` when there is any (R17), as the data build does for a curated one (R2).
 */
export function refusedProfileItems(shared: Pick<SharedProfile, 'ligados' | 'guardados'>, catalog: ShowcaseCatalog): string[] {
  const find = catalogLookup(asCatalog(catalog))
  return [...shared.ligados, ...shared.guardados].filter((id) => refusedItem(id, find) !== null)
}

/** Every problem of data/profiles.json against the catalog; empty when it can be published (R2). */
export function curatedProfileProblems(file: unknown, catalog: ShowcaseCatalog): string[] {
  if (!isObject(file) || file.version !== 1 || !Array.isArray(file.profiles)) return ['data/profiles.json: must be { "version": 1, "profiles": [...] }']
  const seen = new Set<string>()
  return file.profiles.flatMap((p, i) => problemsOf(p, i, catalog, seen))
}

/**
 * The curated profiles the site shows: each one checked again against the loaded catalog, the ones with a problem
 * left out (R11), each with its `SAP-` code.
 */
export function readCuratedProfiles(file: unknown, catalog: ShowcaseCatalog): ShowcaseProfile[] {
  if (!isObject(file) || file.version !== 1 || !Array.isArray(file.profiles)) return []
  const out: ShowcaseProfile[] = []
  const seen = new Set<string>()
  file.profiles.forEach((p, i) => {
    if (problemsOf(p, i, catalog, seen).length) return
    const c = p as CuratedProfile
    const shared = sharedPart(c as unknown as Record<string, unknown>)
    out.push({ ...shared, task: c.task, en: { name: c.en.name.trim(), note: c.en.note.trim() }, code: encodeProfile(shared) })
  })
  return out
}

/** The preview of a profile (R13, R14): the library's, over the site's catalog, with the seals in the catalog's values. */
export function profilePreview(shared: Pick<SharedProfile, 'ligados' | 'guardados'>, catalog: ShowcaseCatalog): ProfilePreview {
  const p = libraryPreview(shared, asCatalog(catalog))
  const items = (list: LibraryPreviewItem[]): PreviewItem[] => list.map((i) => ({ ...i, seal: fromLibrarySeal(i.seal) }))
  const seals = Object.fromEntries(Object.entries(p.seals).map(([k, n]) => [fromLibrarySeal(k as Seal), n])) as ProfilePreview['seals']
  return { ...p, enabled: items(p.enabled), dependencies: items(p.dependencies), stashed: items(p.stashed), seals }
}

/** The command the card hands over (R12). */
export const profileImportCommand = (code: string) => `npx specialist-agent profile import ${code}`

/** The task whose profiles a pack theme links to in "Ache o seu pack" (R19); none for the other themes. */
const TASK_OF_THEME: Readonly<Record<string, ProfileTask>> = { design: 'web', media: 'video', games: 'games' }
export const profileTaskOfTheme = (theme: string | undefined): ProfileTask | null => (theme && Object.hasOwn(TASK_OF_THEME, theme) ? TASK_OF_THEME[theme]! : null)
