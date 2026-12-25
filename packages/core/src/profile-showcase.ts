// The profile showcase (docs/specs/site/profile-showcase.md): the curated profiles of data/profiles.json, the
// check the data build and the site both run on them, and the preview of a profile. The preview, the seal and the
// token weight are the library's own (specialist-context/browser, pinned in package.json), so the site shows what
// `profile import` shows. The library reads the catalog as it is. Pure: it runs in the browser and in Node.
import {
  DEFAULT_PROFILE_IDS,
  RESERVED_PROFILE_IDS,
  catalogLookup,
  itemSeal,
  profilePreview as libraryPreview,
  type Catalog,
  type PreviewItem,
  type ProfilePreview,
  type Seal,
} from 'specialist-context/browser'
import { AI_KINDS } from './ai-recipe.ts'
import { GITHUB_LOGIN } from './community.ts'
import { decodeProfile, encodeProfile, type SharedProfile } from './codes.ts'

export type { PreviewItem, ProfilePreview, Seal }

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
const asCatalog = (c: ShowcaseCatalog): Catalog | null | undefined => c as Catalog | null | undefined

/** Ids a curated profile can never take: the default profiles and the reserved words (R2). */
export const TAKEN_PROFILE_IDS: ReadonlySet<string> = new Set([...DEFAULT_PROFILE_IDS, ...RESERVED_PROFILE_IDS])

const letters = (v: unknown) => (typeof v === 'string' ? [...v.trim()].length : 0)
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The SharedProfile part of a curated profile, in the code's key order (task and en stay out of the code). */
function sharedPart(p: Record<string, unknown>): SharedProfile {
  return {
    version: 1,
    id: p.id as string,
    name: p.name as string,
    note: p.note as string,
    keywords: p.keywords as string[],
    categories: p.categories as string[],
    enabled: p.enabled as string[],
    stashed: p.stashed as string[],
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
    if (TAKEN_PROFILE_IDS.has(p.id)) out.push(`${name}: the id is a default profile's or a reserved word`)
    seen.add(p.id)
  }
  const find = catalogLookup(asCatalog(catalog))
  const ids = [...(Array.isArray(p.enabled) ? p.enabled : []), ...(Array.isArray(p.stashed) ? p.stashed : [])]
  for (const id of ids) {
    const m = find(String(id))
    const refused = refusedItem(String(id), find)
    if (refused === 'missing') out.push(`${name}: item "${String(id)}" is not in the catalog`)
    else if (refused === 'program') out.push(`${name}: item "${id}" is a program (${String(m?.kind)}), which a profile cannot enable or stash`)
    else if (m && itemSeal(m) === 'risk') out.push(`${name}: item "${id}" has the seal risk`)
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
export function refusedProfileItems(shared: Pick<SharedProfile, 'enabled' | 'stashed'>, catalog: ShowcaseCatalog): string[] {
  const find = catalogLookup(asCatalog(catalog))
  return [...shared.enabled, ...shared.stashed].filter((id) => refusedItem(id, find) !== null)
}

/** The task of a community profile: one of the five, or `other` (R8). */
export type CommunityTask = ProfileTask | 'other'

/** A profile sent as an issue and approved by curation, as data/community.json stores it (R5). */
export interface CommunityProfile {
  number: number
  author: { login: string; avatar: string }
  url: string
  /** YYYY-MM-DD, or empty when unknown. */
  createdAt: string
  task: CommunityTask
  code: string
  /** The 👍 and 👎 reactions on the issue (R9). */
  worked: { yes: number; no: number }
}

/** A community profile ready for a card: the entry plus what its code says. */
export interface SharedCommunityProfile extends CommunityProfile {
  profile: SharedProfile
}

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)

/**
 * The community profiles that can be shown, in the order of the file (R11): a github.com address, a code that reads,
 * no item outside the catalog, no program and no item with the seal `risk`. An unknown task becomes `other`; a login
 * or an avatar that is not GitHub's becomes empty.
 */
export function readCommunityProfiles(raw: unknown, catalog: ShowcaseCatalog): SharedCommunityProfile[] {
  const list = isObject(raw) && Array.isArray(raw.profiles) ? raw.profiles : []
  const find = catalogLookup(asCatalog(catalog))
  const atRisk = (id: string) => {
    const m = find(id)
    return !!m && itemSeal(m) === 'risk'
  }
  return list.flatMap((x): SharedCommunityProfile[] => {
    if (!isObject(x) || typeof x.url !== 'string' || !/^https:\/\/github\.com\//.test(x.url)) return []
    const profile = decodeProfile(x.code)
    if ('error' in profile || refusedProfileItems(profile, catalog).length || [...profile.enabled, ...profile.stashed].some(atRisk)) return []
    const author = isObject(x.author) ? x.author : {}
    const worked = isObject(x.worked) ? x.worked : {}
    return [{
      number: count(x.number),
      author: {
        login: typeof author.login === 'string' && GITHUB_LOGIN.test(author.login) ? author.login : '',
        avatar: typeof author.avatar === 'string' && /^https:\/\/avatars\.githubusercontent\.com\//.test(author.avatar) ? author.avatar : '',
      },
      url: x.url,
      createdAt: typeof x.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.createdAt) ? x.createdAt : '',
      task: isProfileTask(x.task) ? x.task : 'other',
      code: encodeProfile(profile),
      worked: { yes: count(worked.yes), no: count(worked.no) },
      profile,
    }]
  })
}

/** How many votes the "did it work?" line needs before it says a proportion (R15). */
export const MIN_VOTES = 3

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

/** The preview of a profile (R13, R14): the library's, over the site's catalog. */
export function profilePreview(shared: Pick<SharedProfile, 'enabled' | 'stashed'>, catalog: ShowcaseCatalog): ProfilePreview {
  return libraryPreview(shared, asCatalog(catalog))
}

/** The command the card hands over (R12). */
export const profileImportCommand = (code: string) => `npx specialist-agent profile import ${code}`

/** The task whose profiles a pack theme links to in "Ache o seu pack" (R19); none for the other themes. */
const TASK_OF_THEME: Readonly<Record<string, ProfileTask>> = { design: 'web', media: 'video', games: 'games' }
export const profileTaskOfTheme = (theme: string | undefined): ProfileTask | null => (theme && Object.hasOwn(TASK_OF_THEME, theme) ? TASK_OF_THEME[theme]! : null)