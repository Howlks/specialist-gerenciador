'use client'
// "Funciona com": the AIs the catalog projects work with, each with its count, opening Explore filtered by it.
// The count is the one Explore shows for that value with no other filter (projects under the star threshold stay out).
import Link from '@/components/SiteLink'
import { TARGETS, emptyFilter, filterEntries, toParams } from '@specialist-agent/core/filters'
import { valueLabel } from '@specialist-agent/core/filter-texts'
import { STAR_THRESHOLD } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { ITEM_ENTRIES } from '../explore/filters'
import s from './AiStrip.module.css'

const COUNTS = filterEntries(ITEM_ENTRIES, emptyFilter(), { now: 0, starThreshold: STAR_THRESHOLD }).counts.f.target

/** Each AI with at least one project, in the core order, and the Explore link filtered by it. */
export const AI_TARGETS = TARGETS.filter((t) => COUNTS[t]).map((t) => ({
  id: t,
  count: COUNTS[t]!,
  href: `/explore?${toParams({ ...emptyFilter(), f: { target: [t] } })}`,
}))

export function AiStrip() {
  const T = useT()
  if (!AI_TARGETS.length) return null
  return (
    <nav className={s.strip} aria-labelledby="aiStrip">
      <span id="aiStrip" className={s.label}>
        {T.t('home.aiH')}
      </span>
      <ul>
        {AI_TARGETS.map((a) => (
          <li key={a.id}>
            <Link href={a.href}>
              <b>{valueLabel('target', a.id, T.lang)}</b>
              <span>{T.tn('home.aiN', a.count)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
