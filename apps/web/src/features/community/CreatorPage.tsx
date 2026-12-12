'use client'
// The page of one creator of the catalog videos, /creators/<slug> (site/creator-page.md): the channel, the videos, the
// projects they show, the official packs with those projects, all from the catalog, and the creator's courses
// (site/creator-courses.md). Nothing is fetched and nothing plays here: the videos open on the platform, each project
// opens on its own page and each course on its sales page.
import Link from 'next/link'
import { itemById } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { creatorRoute, itemRoute, packRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { WithShare } from '../share/ShareMenu'
import { coursesOfChannel, CREATOR_COURSES, type CreatorCourse } from './creator-courses'
import { creatorPlatform } from './creator-list'
import { creatorBySlug, packsOf, videosOf } from './creator-pages'
import { creatorCourseUrl, creatorFixUrl } from './submit'
import s from './CreatorPage.module.css'

/** Every outside link of the page: a new tab, no opener and no referrer (R2). */
const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const

/** `courses` defaults to the curated `data/creator-courses.json`; the tests pass their own list. */
export function CreatorPage({ slug, courses: allCourses = CREATOR_COURSES }: { slug: string; courses?: readonly CreatorCourse[] }) {
  const T = useT()
  const config = useConfig()
  const page = creatorBySlug(slug)
  if (!page) return null
  const { creator } = page
  const courses = coursesOfChannel(creator.channel, allCourses)
  const notice = (T.en && config.afiliados.avisoEn) || config.afiliados.aviso || T.t('affiliate.default')
  const platform = creatorPlatform(creator.channel)
  const videos = videosOf(page)
  const packs = packsOf(page)
  const items = creator.items.map(itemById).filter((m) => !!m)
  return (
    <article className={`screen ${s.page}`}>
      <WithShare path={creatorRoute(slug)} name={creator.name}>
        <nav className={s.trail} aria-label={T.t('ip.trail')}>
          <Link href="/community">{T.t('nav.community')}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{creator.name}</span>
        </nav>
      </WithShare>
      <header className={s.head}>
        <h1>{creator.name}</h1>
        <p className={s.meta}>
          {platform} · {T.tn('hub.crVideos', creator.videos)} · {T.tn('cp.items', creator.items.length)}
          {creator.lang && ` · ${T.t(creator.lang === 'pt' ? 'cp.langPt' : 'cp.langEn')}`}
        </p>
        <p className={s.lead}>{T.t('cp.lead', { x: creator.name })}</p>
        <div className="row-btns">
          <Button href={creator.channel} external rel="noopener noreferrer" variant="pri" icon="ext" aria-label={`${T.t('cp.channel', { x: platform })} ${T.t('hub.newTab')}`}>
            {T.t('cp.channel', { x: platform })}
          </Button>
        </div>
      </header>

      {courses.length > 0 && (
        <section className={s.block} aria-labelledby="cp-courses">
          <h2 id="cp-courses">{T.t(courses.length === 1 ? 'cp.courseH' : 'cp.coursesH', { x: creator.name })}</h2>
          <p className={s.sub}>{T.t('cp.coursesSub')}</p>
          <ul className={s.courses}>
            {courses.map((c) => {
              const title = (T.en && c.en?.title) || c.title
              return (
                <li key={c.url} className={s.course}>
                  <b className={s.courseTitle}>{title}</b>
                  <span className={s.courseMeta}>
                    {c.host} · {T.t(c.lang === 'pt' ? 'cp.courseLangPt' : 'cp.courseLangEn')}
                  </span>
                  <div className="row-btns">
                    <Button href={c.url} external rel={c.affiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer'} size="sm" icon="ext" aria-label={`${T.t('cp.courseOpen')}: ${title} ${T.t('hub.newTab')}`}>
                      {T.t('cp.courseOpen')}
                    </Button>
                  </div>
                  {c.affiliate && <span className={s.courseNotice}>{notice}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className={s.block} aria-labelledby="cp-videos">
        <h2 id="cp-videos">{T.t('cp.videosH')}</h2>
        <ul className={s.videos}>
          {videos.map((v) => {
            const item = itemById(v.item)
            return (
              <li key={v.url} className={s.video}>
                <a className={s.videoTitle} href={v.url} {...OUT}>
                  {v.title}
                  <span className="sr"> {T.t('hub.newTab')}</span>
                </a>
                {item && (
                  <span className={s.videoAbout}>
                    {T.t('hub.crAbout')}{' '}
                    <Link className="link" href={itemRoute(item.id)}>
                      {T.name(item)}
                    </Link>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className={s.block} aria-labelledby="cp-items">
        <h2 id="cp-items">{T.t('cp.itemsH')}</h2>
        <ul className={s.items}>
          {items.map((m) => (
            <li key={m.id} className={s.item}>
              <Link className={s.itemName} href={itemRoute(m.id)}>
                {T.name(m)}
              </Link>
              {(T.tx(m, 'what') || T.tx(m, 'sub')) && <span className={s.itemWhat}>{T.tx(m, 'what') || T.tx(m, 'sub')}</span>}
            </li>
          ))}
        </ul>
      </section>

      {packs.length > 0 && (
        <section className={s.block} aria-labelledby="cp-packs">
          <h2 id="cp-packs">{T.t('cp.packsH')}</h2>
          <p className={s.sub}>{T.t('cp.packsSub')}</p>
          <ul className={s.packs}>
            {packs.map((p) => (
              <li key={p.id}>
                <Link className={s.pack} href={packRoute(p.id)}>
                  {T.tx(p, 'name') || p.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className={s.note}>
        {T.t('cp.note')}{' '}
        <a className="link" href={creatorFixUrl(config.comunidade.repositorio, creator.name, creatorRoute(slug))} {...OUT}>
          {T.t('cp.fix')}
          <span className="sr"> {T.t('hub.newTab')}</span>
        </a>
        {' · '}
        <a className="link" href={creatorCourseUrl(config.comunidade.repositorio, creator.name, creator.channel)} {...OUT}>
          {T.t('cp.courseAsk')}
          <span className="sr"> {T.t('hub.newTab')}</span>
        </a>
      </p>
    </article>
  )
}
