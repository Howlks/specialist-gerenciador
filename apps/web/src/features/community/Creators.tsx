'use client'
// The creators whose videos the catalog links (site/community-hub.md R15): the channel opens outside, the items open on
// their own pages. The first CREATORS_SHOWN show; "Ver todos" shows the rest.
import { useState } from 'react'
import Link from 'next/link'
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { itemRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { CREATORS_SHOWN, creatorPlatform, creatorsFor, type Creator } from './creator-list'
import s from './CommunityHub.module.css'

export function Creators({ list }: { list: readonly Creator[] }) {
  const T = useT()
  const [all, setAll] = useState(false)
  const sorted = creatorsFor(list, T.lang === 'en' ? 'en' : 'pt')
  const shown = all ? sorted : sorted.slice(0, CREATORS_SHOWN)
  return (
    <>
      <ul className={s.creators}>
        {shown.map((c) => (
          <li key={c.channel} className={s.creator}>
            <a className={s.creatorName} href={c.channel} target="_blank" rel="noopener noreferrer">
              {c.name}
              <span className="sr"> {T.t('hub.newTab')}</span>
            </a>
            <span className={s.creatorMeta}>
              {creatorPlatform(c.channel)} · {T.tn('hub.crVideos', c.videos)}
            </span>
            <span className={s.creatorItems}>
              {T.t('hub.crAbout')}{' '}
              {c.items.map((id, i) => {
                const item = itemById(id)
                return (
                  item && (
                    <span key={id}>
                      {i > 0 && ', '}
                      <Link className="link" href={itemRoute(id)}>
                        {T.name(item)}
                      </Link>
                    </span>
                  )
                )
              })}
            </span>
          </li>
        ))}
      </ul>
      {!all && sorted.length > CREATORS_SHOWN && (
        <div className="row-btns">
          <Button onClick={() => setAll(true)} icon="list">
            {T.t('hub.crAll', { n: sorted.length })}
          </Button>
        </div>
      )}
    </>
  )
}
