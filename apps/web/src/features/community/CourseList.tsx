'use client'
// A list of creator courses (site/creator-courses.md R4, R8): each course has its title, the sales page's host, the
// language of the lessons and "Ver o curso", which opens the creator's own sales page. An affiliate link carries
// `sponsored` and the affiliate notice. The creator page lists one creator's courses; the community page lists every
// course with the creator's name linked to their page. Nothing is counted: the button is a plain outside link.
import Link from '@/components/SiteLink'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { creatorRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import type { CreatorCourse } from './creator-courses'
import { creatorBySlug, slugOfChannel } from './creator-pages'
import s from './CourseList.module.css'

/** The creator of a course, with the page name, when the creator has a page (R8). */
function CourseBy({ channel }: { channel: string }) {
  const T = useT()
  const slug = slugOfChannel(channel)
  const page = slug ? creatorBySlug(slug) : undefined
  if (!slug || !page) return null
  return (
    <span className={s.by}>
      {T.t('hub.courseBy')}{' '}
      <Link className="link" href={creatorRoute(slug)}>
        {page.creator.name}
      </Link>
    </span>
  )
}

/** `withCreator` adds "por <name>" to each course, for the community page (R8). */
export function CourseList({ courses, withCreator = false }: { courses: readonly CreatorCourse[]; withCreator?: boolean }) {
  const T = useT()
  const config = useConfig()
  const notice = (T.en && config.affiliates.noticeEn) || config.affiliates.notice || T.t('affiliate.default')
  return (
    <ul className={s.courses}>
      {courses.map((c) => {
        const title = (T.en && c.en?.title) || c.title
        return (
          <li key={c.url} className={s.course}>
            <b className={s.title}>{title}</b>
            {withCreator && <CourseBy channel={c.channel} />}
            <span className={s.meta}>
              {c.host} · {T.t(c.lang === 'pt' ? 'cp.courseLangPt' : 'cp.courseLangEn')}
            </span>
            <div className="row-btns">
              <Button href={c.url} external rel={c.affiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer'} size="sm" icon="ext" aria-label={`${T.t('cp.courseOpen')}: ${title} ${T.t('hub.newTab')}`}>
                {T.t('cp.courseOpen')}
              </Button>
            </div>
            {c.affiliate && <span className={s.notice}>{notice}</span>}
          </li>
        )
      })}
    </ul>
  )
}
