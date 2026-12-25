// /newsletter and /newsletter/<week>, with their twins under /pt (site/newsletter.md R1 to R3, site/language.md R17).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { NewsletterIssue } from '@specialist-agent/core/newsletter'
import { NewsletterIssuePage } from '@/features/newsletter/NewsletterIssue'
import { NewsletterList } from '@/features/newsletter/NewsletterList'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import type { IssueSummary } from '@/lib/newsletter'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { NEWSLETTER_ROUTE, newsletterMetadata, pageTitle, routeMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ week?: string[] }>
}

export const newsletterParams = () => [{ week: [] as string[] }, ...NEWSLETTERS.map((issue) => ({ week: [issue.week] }))]

/** What another page shows of an issue: never its body, which goes only to the issue's own page. */
const summaryOf = ({ week, title, titleEn }: NewsletterIssue): IssueSummary => ({ week, title, titleEn })

/** The place of the issue of an address in the list, -1 when the address is not of a published issue. */
const placeOf = (week: string[]) => (week.length === 1 ? NEWSLETTERS.findIndex((issue) => issue.week === week[0]) : -1)

export async function newsletterPageMetadata({ params }: Props, lang: Language): Promise<Metadata> {
  const { week = [] } = await params
  const brand = publicConfig().brand
  if (!week.length) {
    // With no issue the page has nothing to index yet (R7).
    const list = routeMetadata(brand, NEWSLETTER_ROUTE, pageTitle('nav.newsletter', lang), pageTitle('nl.sub', lang), undefined, lang)
    return NEWSLETTERS.length ? list : { ...list, robots: { index: false, follow: true } }
  }
  const issue = NEWSLETTERS[placeOf(week)]
  return issue ? newsletterMetadata(brand, issue, lang) : {}
}

export async function NewsletterRoute({ params }: Props) {
  const { week = [] } = await params
  if (!week.length) return <NewsletterList issues={NEWSLETTERS.map(summaryOf)} />
  const place = placeOf(week)
  const issue = NEWSLETTERS[place]
  if (!issue) notFound()
  // Newest first: the issue of the week before comes after it in the list. Past either end of the list there is none.
  const [older, newer] = [NEWSLETTERS[place + 1], NEWSLETTERS[place - 1]]
  return <NewsletterIssuePage issue={issue} older={older && summaryOf(older)} newer={newer && summaryOf(newer)} />
}
