'use client'
// "Explore N projetos" on the home page: the find-your-pack field, the categories (the "use" filter of Explore) with
// the counts Explore shows, and the most starred projects of the chosen one, with the link to Explore filtered by it.
import Link from 'next/link'
import { useState } from 'react'
import { USES, emptyFilter, filterEntries, toParams, type Entry } from '@specialist-agent/core/filters'
import { valueLabel } from '@specialist-agent/core/filter-texts'
import { STAR_THRESHOLD, itemById, totalStars, type Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon, type IconName } from '@/components/Icon'
import { Section } from '@/components/Section'
import { useDrawer } from '../drawer/DrawerProvider'
import { ITEM_ENTRIES } from '../explore/filters'
import { FindBox } from '../find-pack/FindBox'
import s from './Browse.module.css'

const SIZE = 6
const CONTEXT = { now: 0, starThreshold: STAR_THRESHOLD }
const ALL = filterEntries(ITEM_ENTRIES, emptyFilter(), CONTEXT)
const top = (list: readonly Entry[]): Item[] =>
  [...list]
    .sort((a, b) => b.attrs.stars - a.attrs.stars)
    .slice(0, SIZE)
    .flatMap((e) => itemById(e.id) ?? [])

/** "Tudo" and each use with at least one project, in the core order: the count and the list Explore shows for it. */
export const BROWSE_CATEGORIES = [
  { id: 'all', count: ALL.list.length, href: '/explore', items: top(ALL.list) },
  ...USES.filter((u) => ALL.counts.f.use[u]).map((u) => {
    const f = { ...emptyFilter(), f: { use: [u] } }
    return { id: u as string, count: ALL.counts.f.use[u]!, href: `/explore?${toParams(f)}`, items: top(filterEntries(ITEM_ENTRIES, f, CONTEXT).list) }
  }),
]

const KIND_ICON: Record<string, IconName> = { plugin: 'plug', mod: 'spark', skill: 'bulb', mcp: 'link', app: 'app', cli: 'terminal', lib: 'code' }

function BrowseCard({ item }: { item: Item }) {
  const T = useT()
  const { openItem } = useDrawer()
  return (
    <article className={s.card}>
      <span className={s.icon} aria-hidden="true">
        <Icon name={KIND_ICON[item.kind] ?? 'spark'} />
      </span>
      <div className={s.top}>
        <button type="button" className={s.name} onClick={() => openItem(item.id)}>
          {T.name(item)}
        </button>
        <span className={s.kind}>{T.kindL(item.kind)}</span>
      </div>
      <span className={s.owner}>{item.repo.split('/')[0]}</span>
      <p className={s.what}>{T.tx(item, 'what')}</p>
      <span className={s.key}>
        <span title={T.t('st.stars')}>
          <Icon name="star" />
          {T.num(item.gh.estrelas)}
        </span>
        <span className={s.sub}>{T.tx(item, 'sub')}</span>
        <Icon name="chevron" className={s.chev} />
      </span>
    </article>
  )
}

export function Browse() {
  const T = useT()
  const [chosen, setChosen] = useState('all')
  const cat = BROWSE_CATEGORIES.find((c) => c.id === chosen) ?? BROWSE_CATEGORIES[0]!
  const label = (id: string) => (id === 'all' ? T.t('browse.all') : valueLabel('use', id, T.lang))
  return (
    <Section id="browse" title={T.t('browse.h', { n: T.num(BROWSE_CATEGORIES[0]!.count) })} sub={T.t('browse.sub', { stars: T.num(totalStars()) })}>
      <FindBox />
      <div className={s.layout}>
        <div className={s.side} role="group" aria-label={T.t('browse.cats')}>
          {BROWSE_CATEGORIES.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === cat.id} onClick={() => setChosen(c.id)}>
              <span className={s.catName}>{label(c.id)}</span>{' '}
              <span className={s.count}>{T.num(c.count)}</span>
            </button>
          ))}
        </div>
        <div className={s.main}>
          <div className={s.mainHead}>
            <h3 id="browseList">{cat.id === 'all' ? T.t('browse.popularAll') : T.t('browse.popular', { x: label(cat.id) })}</h3>
            <Link className="link" href={cat.href} aria-label={T.t('browse.seeAllAria', { x: label(cat.id) })}>
              {T.t('browse.seeAll')}
            </Link>
          </div>
          <ul className={s.grid} aria-labelledby="browseList">
            {cat.items.map((m) => (
              <li key={m.id}>
                <BrowseCard item={m} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  )
}
