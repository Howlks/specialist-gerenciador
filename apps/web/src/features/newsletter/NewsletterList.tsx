'use client'
// The list of published newsletters, /newsletter (site/newsletter.md R1, R6, R12). It gets the week and the titles of
// each issue, in the order to show them; the body of an issue goes only to its own page.
import Link from '@/components/SiteLink'
import { useT } from '@/lib/i18n/LanguageProvider'
import { issueTitle, titleLang, weekLabel, type IssueSummary } from '@/lib/newsletter'
import { NEWSLETTER_FEED, newsletterRoute } from '@/lib/seo'
import { Empty } from '@/components/Empty'
import { SectionHeader } from '@/components/Section'
import s from './Newsletter.module.css'

export function NewsletterList({ issues }: { issues: readonly IssueSummary[] }) {
  const T = useT()
  return (
    <div className={`screen ${s.page}`}>
      <SectionHeader title={T.t('nav.newsletter')} sub={T.t('nl.sub')} primary />
      {issues.length ? (
        <>
          <ul className={s.list}>
            {issues.map((issue) => (
              <li key={issue.week}>
                <Link href={newsletterRoute(issue.week)} className={s.row}>
                  <span className={s.week}>{weekLabel(T, issue.week)}</span>
                  <span className={s.title} lang={titleLang(issue, T.en)}>
                    {issueTitle(issue, T.en)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {/* A plain link: the feed is a file, and the router would first ask for it as a page (R5, R12). */}
          <p className={s.feed}>
            <a href={NEWSLETTER_FEED}>{T.t('nl.feed')}</a>
          </p>
        </>
      ) : (
        <Empty>
          <p>{T.t('nl.empty')}</p>
        </Empty>
      )}
    </div>
  )
}
