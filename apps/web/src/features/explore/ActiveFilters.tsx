'use client'
// Active filters as removable chips, in the panel order, and "Limpar tudo" with two or more things on (the search counts).
// One line that scrolls sideways with faded edges, so the bar never changes height. Removing a chip moves the focus
// to the next one (or to the search when none is left), so the keyboard never falls back to the top of the page.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { UNKNOWN, toggle, type Facet, type Filter } from '@specialist-agent/core/filters'
import { daysLabel, filterText, groupLabel, scoreLabel } from '@specialist-agent/core/filter-texts'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { Icon } from '@/components/Icon'
import { facetValueLabel } from './filters'
import s from './FilterShell.module.css'

export interface ActiveFilter {
  id: string
  /** Text on the chip. */
  label: string
  /** Group and value, for the tooltip. */
  title: string
  remove: (f: Filter) => Filter
}

/** Groups in the order of the panel, around the ranges (stars after `cat`, the date before `security`). */
const BEFORE_RANGES: readonly Facet[] = ['status', 'kind', 'target', 'use', 'os', 'gpu', 'env', 'cat']
const AFTER_RANGES: readonly Facet[] = ['security', 'media', 'size', 'network', 'access', 'license', 'language']

/** Every filter that is on, with its name and how to turn it off. The search and the sort order are not filters. */
export function activeFilters(f: Filter, T: Translator): ActiveFilter[] {
  const lang = T.lang
  const list: ActiveFilter[] = []
  const add = (id: string, label: string, title: string, remove: ActiveFilter['remove']) => list.push({ id, label, title, remove })
  if (f.fits) add('fits', filterText('fits', lang), filterText('fitsHint', lang), (x) => ({ ...x, fits: false }))
  const facet = (k: Facet) => {
    for (const v of f.f[k] || []) {
      const name = facetValueLabel(k, v, T)
      const title = `${groupLabel(k, lang)}: ${name}`
      add(`${k}:${v}`, v === UNKNOWN ? title : name, title, (x) => toggle(x, k, v))
    }
  }
  BEFORE_RANGES.forEach(facet)
  if (f.minStars) {
    const label = T.t('ex.chip.minStars', { n: T.num(f.minStars) })
    add('minStars', label, label, (x) => ({ ...x, minStars: 0 }))
  }
  if (f.maxStars) {
    const label = T.t('ex.chip.maxStars', { n: T.num(f.maxStars) })
    add('maxStars', label, label, (x) => ({ ...x, maxStars: 0 }))
  }
  if (f.contrib) {
    const label = T.t('ex.chip.contrib', { n: T.num(f.contrib) })
    add('contrib', label, label, (x) => ({ ...x, contrib: 0 }))
  }
  if (f.minScore) add('score', scoreLabel(f.minScore, lang), `${filterText('score', lang)}: ${scoreLabel(f.minScore, lang)}`, (x) => ({ ...x, minScore: 0 }))
  if (f.days) add('days', daysLabel(f.days, lang), `${filterText('days', lang)}: ${daysLabel(f.days, lang)}`, (x) => ({ ...x, days: 0 }))
  AFTER_RANGES.forEach(facet)
  if (f.funding) add('funding', filterText('funding', lang), filterText('funding', lang), (x) => ({ ...x, funding: false }))
  if (f.newProjects) add('new', T.t('ex.chip.new'), T.t('ex.f.new'), (x) => ({ ...x, newProjects: false }))
  return list
}

/** Which edges of the strip have more chips past them, for the fade. */
function fadeOf(el: HTMLElement): string {
  const start = el.scrollLeft > 1
  const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
  return start && end ? 'both' : start ? 'start' : end ? 'end' : ''
}

interface Props {
  f: Filter
  change: (update: Filter | ((f: Filter) => Filter)) => void
  clear: () => void
  /** Where the focus goes when the last chip is removed. */
  onEmpty: () => void
}

export function ActiveFilters({ f, change, clear, onEmpty }: Props) {
  const T = useT()
  const list = activeFilters(f, T)
  const things = list.length + (f.q.trim() ? 1 : 0)
  const box = useRef<HTMLDivElement>(null)
  const refocus = useRef<number | null>(null)
  useLayoutEffect(() => {
    const i = refocus.current
    if (i === null) return
    refocus.current = null
    const chips = box.current?.querySelectorAll<HTMLButtonElement>('button[data-chip]') ?? []
    const next = chips[Math.min(i, chips.length - 1)]
    if (next) next.focus()
    else onEmpty()
  })
  const ids = list.map((a) => a.id).join('|')
  useEffect(() => {
    const el = box.current
    if (!el) return
    const update = () => {
      const fade = fadeOf(el)
      if (fade) el.setAttribute('data-fade', fade)
      else el.removeAttribute('data-fade')
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    ro?.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [ids, things])
  const chips = list.map((a, i) => (
    <button
      key={a.id}
      type="button"
      data-chip=""
      className={s.chip}
      title={a.title}
      aria-label={T.t('ex.remove', { x: a.label })}
      onClick={() => {
        refocus.current = i
        change(a.remove)
      }}
    >
      <span>{a.label}</span>
      <Icon name="x" />
    </button>
  ))
  return (
    <>
      {(list.length > 0 || things >= 2) && <span className={s.sep} aria-hidden="true" />}
      <div ref={box} className={s.strip} role={list.length ? 'group' : undefined} aria-label={list.length ? T.t('ex.active') : undefined}>
        {chips}
        {things >= 2 && (
          <button
            type="button"
            className={s.clearAll}
            onClick={() => {
              refocus.current = 0
              clear()
            }}
          >
            {filterText('clear', T.lang)}
          </button>
        )}
      </div>
    </>
  )
}
