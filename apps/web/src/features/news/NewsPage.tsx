'use client'
// The news page, /news (site/news.md): what entered and changed in the catalog and in the manager, week by week, with
// one filter, by kind. A card never installs anything: it leads to the page of the item or pack, where the seal and the
// install button are, or to the notes of a release (R4).
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { byWeek, kindOf, NEWS_KINDS, type NewsEntry, type NewsKind } from '@/features/news/news'
import { NEWS_FEED } from '@/lib/seo'
import { Chip, Chips } from '@/components/Chip'
import { Empty } from '@/components/Empty'
import { Icon, type IconName } from '@/components/Icon'
import { SectionHeader } from '@/components/Section'
import { cardText } from './news-text'
import s from './NewsPage.module.css'

const KIND_ICON: Record<NewsKind, IconName> = { item: 'spark', pack: 'list', app: 'app', newsletter: 'bulb' }

/** Writes `?type=` with replaceState (no history step), keeping the other parameters and the hash (R5). */
function writeType(kind: NewsKind | null) {
  const url = new URL(window.location.href)
  if (kind) url.searchParams.set('type', kind)
  else url.searchParams.delete('type')
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
}

export function NewsPage({ entries }: { entries: readonly NewsEntry[] }) {
  const T = useT()
  const [kind, setKind] = useState<NewsKind | null>(null)
  // The address can name a kind; the HTML comes out with every kind, and the browser applies it after loading (R5).
  useEffect(() => setKind(kindOf(new URLSearchParams(window.location.search).get('type'))), [])
  const counts = useMemo(() => {
    const c: Partial<Record<NewsKind, number>> = {}
    for (const e of entries) c[e.kind] = (c[e.kind] || 0) + 1
    return c
  }, [entries])
  const kinds = NEWS_KINDS.filter((k) => counts[k])
  const pick = (k: NewsKind | null) => {
    setKind(k)
    writeType(k)
  }
  const weeks = byWeek(kind ? entries.filter((e) => e.kind === kind) : entries)
  return (
    <div className={`screen ${s.page}`}>
      <SectionHeader title={T.t('nav.news')} sub={T.t('news.sub')} primary />
      {entries.length ? (
        <>
          <Chips label={T.t('news.filter')}>
            <Chip active={!kind} onClick={() => pick(null)} count={entries.length}>
              {T.t('news.all')}
            </Chip>
            {kinds.map((k) => (
              <Chip key={k} active={kind === k} onClick={() => pick(k)} count={counts[k]}>
                {T.t(`news.f.${k}`)}
              </Chip>
            ))}
          </Chips>
          {weeks.map((week) => (
            <section key={week.monday} className={s.week} aria-labelledby={`news-${week.monday}`}>
              <h2 id={`news-${week.monday}`} className={s.weekTitle}>
                {T.t('news.week', { date: T.data(week.monday) })}
              </h2>
              <ul className={s.cards}>
                {week.entries.map((e) => (
                  <li key={e.key}>
                    <NewsCard entry={e} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {/* Plain links: the feeds are files, and the router would first ask for them as pages. */}
          <p className={s.feed}>
            {T.t('news.follow')} <a href={NEWS_FEED}>JSON Feed</a> · <a href="/feed.xml">RSS</a>
          </p>
        </>
      ) : (
        <Empty>
          <p>{T.t('news.empty')}</p>
        </Empty>
      )}
    </div>
  )
}

function NewsCard({ entry }: { entry: NewsEntry }) {
  const T = useT()
  const text = cardText(entry, T)
  const external = entry.href.startsWith('https://')
  return (
    <article className={s.card}>
      <span className={s.tile} data-kind={entry.kind} aria-hidden="true">
        <Icon name={KIND_ICON[entry.kind]} />
      </span>
      <div className={s.body}>
        <p className={s.label}>
          <span>{text.label}</span>
          <time dateTime={entry.date}>{T.data(entry.date)}</time>
        </p>
        <h3 className={s.title} lang={text.titleLang}>
          {text.title}
        </h3>
        {text.detail && <p className={s.detail}>{text.detail}</p>}
        {entry.release && entry.release.notes.length > 0 && (
          // The notes as each release wrote them: the newer ones in English, the first ones in Portuguese (R7).
          <ul className={s.notes}>
            {entry.release.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {external ? (
          <a className={s.go} href={entry.href} target="_blank" rel="noopener">
            {text.action}
            <Icon name="ext" />
          </a>
        ) : (
          <Link className={s.go} href={entry.href}>
            {text.action}
            <Icon name="chevron" />
          </Link>
        )}
      </div>
    </article>
  )
}
