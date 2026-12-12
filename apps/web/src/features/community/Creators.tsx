'use client'
// The creators whose videos the catalog links (site/community-hub.md R15): the name opens the creator's page
// (site/creator-page.md), the platform opens the channel outside, the items open on their own pages. The first
// CREATORS_SHOWN show; "Ver todos" shows the rest.
import { useState } from 'react'
import Link from 'next/link'
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { creatorRoute, itemRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { CREATORS_SHOWN, creatorPlatform, creatorsFor, type Creator } from './creator-list'
import { slugOfChannel } from './creator-pages'
import s from './CommunityHub.module.css'

/** The name, linked to the creator's page when there is one. */
function CreatorName({ creator }: { creator: Creator }) {
  const slug = slugOfChannel(creator.channel)
  if (!slug) return <span className={s.creatorName}>{creator.name}</span>
  return (
    <Link className={s.creatorName} href={creatorRoute(slug)}>
      {creator.name}
    </Link>
  )
}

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
            <CreatorName creator={c} />
            <span className={s.creatorMeta}>
              <a href={c.channel} target="_blank" rel="noopener noreferrer">
                {creatorPlatform(c.channel)}
                <span className="sr"> {T.t('hub.newTab')}</span>
              </a>{' '}
              · {T.tn('hub.crVideos', c.videos)}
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
