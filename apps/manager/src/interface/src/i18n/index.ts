// Dictionaries and the t() function: same key in both languages, checked by TypeScript.
import { analysis as ptAnalysis } from './pt/analysis'
import { base as ptBase } from './pt/base'
import { git as ptGit } from './pt/git'
import { profiles as ptProfiles } from './pt/profiles'
import { resources as ptResources } from './pt/resources'
import { rules as ptRules } from './pt/rules'
import { screens as ptScreens } from './pt/screens'
import { systemTips as ptSystemTips } from './pt/system-tips'
import { sync as ptSync } from './pt/sync'
import { team as ptTeam } from './pt/team'
import { analysis as enAnalysis } from './en/analysis'
import { base as enBase } from './en/base'
import { git as enGit } from './en/git'
import { profiles as enProfiles } from './en/profiles'
import { resources as enResources } from './en/resources'
import { rules as enRules } from './en/rules'
import { screens as enScreens } from './en/screens'
import { systemTips as enSystemTips } from './en/system-tips'
import { sync as enSync } from './en/sync'
import { team as enTeam } from './en/team'
import type { Lang } from '../../../shared/types'
import type { Entry } from './types'

export const pt = { ...ptBase, ...ptScreens, ...ptSync, ...ptResources, ...ptProfiles, ...ptSystemTips, ...ptTeam, ...ptRules, ...ptGit, ...ptAnalysis }
export const en: Record<TextKey, Entry> = { ...enBase, ...enScreens, ...enSync, ...enResources, ...enProfiles, ...enSystemTips, ...enTeam, ...enRules, ...enGit, ...enAnalysis }

export type TextKey = keyof typeof pt
type Args<K extends TextKey> = (typeof pt)[K] extends (...a: infer A) => string ? A : []
export type Translate = <K extends TextKey>(key: K, ...args: Args<K>) => string

/** Key built on the fly (for example, from a catalog id): with no translation, returns the key itself. */
export type TranslateLoose = (key: string, ...args: unknown[]) => string

export function translator(lang: Lang): { t: Translate; tl: TranslateLoose } {
  const dict: Record<string, Entry> = lang === 'en' ? en : pt
  const fallback: Record<string, Entry> = pt
  const tl: TranslateLoose = (key, ...args) => {
    const v = dict[key] ?? fallback[key] ?? key
    return typeof v === 'function' ? v(...args) : v
  }
  return { t: tl as Translate, tl }
}
