// Dicionários e a função t(): mesma chave nos dois idiomas, conferida pelo TypeScript.
import { base as ptBase } from './pt/base'
import { recursos as ptRecursos } from './pt/recursos'
import { screens as ptScreens } from './pt/screens'
import { sync as ptSync } from './pt/sync'
import { base as enBase } from './en/base'
import { recursos as enRecursos } from './en/recursos'
import { screens as enScreens } from './en/screens'
import { sync as enSync } from './en/sync'
import type { Lang } from '../../../shared/types'
import type { Entry } from './types'

export const pt = { ...ptBase, ...ptScreens, ...ptSync, ...ptRecursos }
export const en: Record<TextKey, Entry> = { ...enBase, ...enScreens, ...enSync, ...enRecursos }

export type TextKey = keyof typeof pt
type Args<K extends TextKey> = (typeof pt)[K] extends (...a: infer A) => string ? A : []
export type Translate = <K extends TextKey>(key: K, ...args: Args<K>) => string

/** Chave montada na hora (por exemplo, a partir de um id do catálogo): sem tradução, devolve a própria chave. */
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
