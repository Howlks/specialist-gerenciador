// The profiles of /profiles (docs/specs/site/profile-showcase.md): the curated ones of data/profiles.json and the
// community ones of data/community.json, checked again against this site's catalog (R11), and the preview of any profile
// with the core's rule (R13, R14).
import communityData from '../../../../../data/community.json'
import profilesData from '../../../../../data/profiles.json'
import { AI_KINDS } from '@specialist-agent/core/ai-recipe'
import { PROFILE_TASKS, isProfileTask, profilePreview, profileTaskOfTheme, readCommunityProfiles, readCuratedProfiles, type PreviewItem, type ProfileTask, type SharedCommunityProfile, type ShowcaseProfile } from '@specialist-agent/core/profile-showcase'
import type { SharedProfile } from '@specialist-agent/core/codes'
import { CATALOG, itemById } from '@/lib/catalog'

export { PROFILE_TASKS, type ProfileTask, type SharedCommunityProfile, type ShowcaseProfile }

/** The community profiles that pass the check, from the newest issue to the oldest (R10, R11). */
export const COMMUNITY_PROFILES: readonly SharedCommunityProfile[] = readCommunityProfiles(communityData, CATALOG)

/** The curated profiles that pass the check against the loaded catalog, in the file's order. */
export const CURATED_PROFILES: readonly ShowcaseProfile[] = readCuratedProfiles(profilesData, CATALOG)

/** The curated profile of a pack's theme, the pack page's "Modo" (site/pack-page.md R13): the first of its task, if any. */
export const profileOfTheme = (theme: string | undefined, list: readonly ShowcaseProfile[] = CURATED_PROFILES): ShowcaseProfile | null => {
  const task = profileTaskOfTheme(theme)
  return (task && list.find((p) => p.task === task)) || null
}

/** The chip a `?task=` value picks: a known task, otherwise "Todas" (''). */
export const taskFromParam = (v: string | null | undefined): ProfileTask | '' => (isProfileTask(v) ? v : '')

/** A program (app, cli, lib) never enters the AI's context: the preview lists it apart. */
const isProgram = (i: PreviewItem) => !AI_KINDS.includes(itemById(i.id)?.kind || '')

/** What the card and the paste field show of a profile: the library's preview, split for the screen. */
export interface ProfileView {
  /** The code's `enabled`, in its order. */
  enabled: PreviewItem[]
  /** The items the enabled ones need, that go into the AI (they stay enabled too). */
  dependencies: PreviewItem[]
  /** The code's `stashed` and what only they need, that go into the AI. */
  stashed: PreviewItem[]
  /** Programs that come as dependencies: installed, never enabled or stashed. */
  programs: PreviewItem[]
  missing: string[]
  seals: Record<PreviewItem['seal'], number>
  cost: { tokens: number; withoutEstimate: number; estimated: boolean }
}

export function profileView(shared: Pick<SharedProfile, 'enabled' | 'stashed'>): ProfileView {
  const p = profilePreview(shared, CATALOG)
  const extra = [...p.dependencies, ...p.stashed]
  return {
    enabled: p.enabled,
    dependencies: p.dependencies.filter((i) => !isProgram(i)),
    stashed: p.stashed.filter((i) => !isProgram(i)),
    programs: extra.filter(isProgram),
    missing: p.missing,
    seals: p.seals,
    cost: { tokens: p.cost.tokens, withoutEstimate: p.cost.withoutEstimate.length, estimated: p.cost.estimated },
  }
}
