'use client'
// The creators whose videos the catalog links (site/community-hub.md R15): the name opens the creator's page
// (site/creator-page.md), the platform opens the channel outside, the items open on their own pages. A creator with a
// course carries "tem curso" (site/creator-courses.md R5). The first CREATORS_SHOWN show; "Ver todos" opens /creators.
import Link from '@/components/SiteLink'
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { CREATORS_ROUTE, creatorRoute, itemRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { CREATORS_SHOWN, creatorPlatform, creatorsFor, type Creator } from './creator-list'
import { coursesOfChannel, CREATOR_COURSES, type CreatorCourse } from './creator-courses'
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

/**
 * `courses` defaults to the curated `data/creator-courses.json`; the tests pass their own list. `everyone`: the whole
 * list from the start (/creators); without it, "Ver todos" leads there.
 */
export function Creators({ list, courses = CREATOR_COURSES, everyone = false }: { list: readonly Creator[]; courses?: readonly CreatorCourse[]; everyone?: boolean }) {
  const T = useT()
  const sorted = creatorsFor(list, T.lang === 'en' ? 'en' : 'pt')
  const shown = everyone ? sorted : sorted.slice(0, CREATORS_SHOWN)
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
              {coursesOfChannel(c.channel, courses).length > 0 && <span className={s.creatorCourse}> · {T.t('hub.crCourse')}</span>}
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
      {!everyone && (
        <div className="row-btns">
          <Button href={CREATORS_ROUTE} icon="list">
            {sorted.length > CREATORS_SHOWN ? T.t('hub.crAll', { n: sorted.length }) : T.t('cr.open')}
          </Button>
        </div>
      )}
    </>
  )
}
