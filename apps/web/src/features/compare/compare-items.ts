'use client'
// Compare 2 or 3 items side by side (site/compare-items.md): the marked items in the saved state, the /compare address
// and the download size the page shows.
import { useMemo } from 'react'
import { itemExists } from '@/lib/catalog'
import { COMPARE_ROUTE, compareRoute } from '@/lib/seo'
import { COMPARE_MAX, changeState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { useToast } from '@/components/Toast'

export { COMPARE_MAX, COMPARE_ROUTE, compareRoute }

/** The ids of `?items=`: only catalog ids, without repeats, at most 3, in the order of the link (R5). */
export function idsFromSearch(search: string): string[] {
  const raw = new URLSearchParams(search).get('items') || ''
  const out: string[] = []
  for (const id of raw.split(',').map((x) => x.trim())) if (itemExists(id) && !out.includes(id) && out.length < COMPARE_MAX) out.push(id)
  return out
}

/** Marks and unmarks items to compare; a 4th is refused with a short message (R2). */
export function useCompareActions() {
  const T = useT()
  const notify = useToast()
  return useMemo(() => {
    const toggle = (id: string) => {
      if (!itemExists(id)) return
      changeState((e) => {
        if (e.compare.includes(id)) return { ...e, compare: e.compare.filter((x) => x !== id) }
        if (e.compare.length >= COMPARE_MAX) {
          notify(T.t('cmp.full'))
          return e
        }
        return { ...e, compare: [...e.compare, id] }
      })
    }
    const remove = (id: string) => changeState((e) => (e.compare.includes(id) ? { ...e, compare: e.compare.filter((x) => x !== id) } : e))
    const clear = () => changeState((e) => (e.compare.length ? { ...e, compare: [] } : e))
    return { toggle, remove, clear }
  }, [T, notify])
}

/** "8 MB", "1,5 GB": the download size the Explore size filter uses (`sizeMb`), in the page language (R6). */
export function sizeText(mb: number, T: Translator): string {
  if (mb < 1) return T.t('cmp.under1')
  if (mb < 1024) return `${Math.round(mb).toLocaleString(T.en ? 'en-US' : 'pt-BR')} MB`
  return `${(mb / 1024).toLocaleString(T.en ? 'en-US' : 'pt-BR', { maximumFractionDigits: 1 })} GB`
}
