'use client'
// "Em alta na semana" on Explore (site/trending-week.md): the projects that gained the most GitHub stars in the last
// weekly stats run, from the catalog's `trending`, with a way to the whole list in that order and to /support.
import Link from '@/components/SiteLink'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { itemRoute } from '@/lib/seo'
import s from './TrendingWeek.module.css'

/** How many projects the strip shows (R2). */
export const TRENDING_SHOWN = 5

/** The items with a positive `trending`, most stars gained first, then by name; at most `n` (R2). */
export function trendingTop(items: readonly Item[], n = TRENDING_SHOWN): Item[] {
  return items
    .filter((m) => typeof m.trending === 'number' && m.trending > 0)
    .sort((a, b) => b.trending! - a.trending! || (a.name || a.id).localeCompare(b.name || b.id))
    .slice(0, n)
}

export function TrendingWeek({ items, onSeeAll }: { items: readonly Item[]; onSeeAll: () => void }) {
  const T = useT()
  const top = trendingTop(items)
  if (!top.length) return null
  return (
    <section className={s.box} aria-labelledby="ex-trending">
      <div className={s.head}>
        <h2 id="ex-trending" className="h4">
          {T.t('trend.h')}
        </h2>
        <button type="button" className="link" onClick={onSeeAll}>
          {T.t('trend.all')}
        </button>
      </div>
      <p className={s.sub}>{T.t('trend.sub')}</p>
      <ol className={s.list}>
        {top.map((m) => (
          <li key={m.id} className={s.row}>
            <Link className={s.name} href={itemRoute(m.id)}>
              {T.name(m)}
            </Link>
            <span className={s.gain}>{T.t('trend.gain', { n: T.num(m.trending!) })}</span>
          </li>
        ))}
      </ol>
      <p className={s.support}>
        {T.t('trend.support')}{' '}
        <Link className="link" href="/support">
          {T.t('trend.supportLink')}
        </Link>
      </p>
    </section>
  )
}
