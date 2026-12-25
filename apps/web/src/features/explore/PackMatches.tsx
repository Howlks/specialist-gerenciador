'use client'
// The packs a search finds, in a compact row above Explore's items (site/explore-and-filters.md R34): at most 3, best
// first, each a link to its page with its cover, name and theme. No row without a search or without a match. The screen
// reader hears only the heading and the links: the cover is decoration and the theme is on the pack page.
import Link from '@/components/SiteLink'
import { useMemo, type CSSProperties } from 'react'
import { bestPacks } from '@specialist-agent/core/filters'
import { CATALOG, packById, themeColor } from '@/lib/catalog'
import { COVER_SIZE, coverSrcSet, packCover, packRoute } from '@/lib/seo'
import { useT } from '@/lib/i18n/LanguageProvider'
import { PACK_ENTRIES } from './filters'
import s from './PackMatches.module.css'

export function PackMatches({ q }: { q: string }) {
  const T = useT()
  const packs = useMemo(() => bestPacks(PACK_ENTRIES, q).flatMap((e) => packById(e.id) ?? []), [q])
  if (!packs.length) return null
  return (
    <div className={s.matches}>
      <h2 className={s.title}>{T.t('ex.packsFor', { q: q.trim() })}</h2>
      <div className={s.row}>
        {packs.map((p) => (
          <Link key={p.id} className={s.pack} href={packRoute(p.id)} prefetch={false} style={{ '--c': themeColor(p.theme) } as CSSProperties}>
            <img className={s.cover} src={packCover(p)} srcSet={coverSrcSet(p)} sizes="76px" alt="" width={COVER_SIZE.width} height={COVER_SIZE.height} loading="lazy" decoding="async" />
            <span className={s.text}>
              <span className={s.name}>{T.tx(p, 'name') || p.name}</span>
              {CATALOG.themes[p.theme] && (
                <span className={s.theme} aria-hidden="true">
                  <i />
                  {T.themeL(p.theme)}
                </span>
              )}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
