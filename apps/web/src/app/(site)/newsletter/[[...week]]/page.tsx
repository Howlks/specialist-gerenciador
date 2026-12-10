import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { NewsletterIssue } from '@specialist-agent/core/newsletter'
import { NewsletterIssuePage } from '@/features/newsletter/NewsletterIssue'
import { NewsletterList } from '@/features/newsletter/NewsletterList'
import { publicConfig } from '@/lib/data.server'
import { TEXTS } from '@/lib/i18n/texts'
import type { IssueSummary } from '@/lib/newsletter'
import { NEWSLETTERS } from '@/lib/newsletter.server'
import { NEWSLETTER_ROUTE, newsletterMetadata, routeMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ week?: string[] }>
}

// The list and the issues in one route: `/newsletter` is the page with no week, and each published issue is one more.
// Two routes would not build, because the static export refuses a dynamic route with no page to generate and the site
// can have no published issue (site/newsletter.md R3). Any other address falls into 404.html.
export const dynamicParams = false

export function generateStaticParams() {
  return [{ week: [] as string[] }, ...NEWSLETTERS.map((issue) => ({ week: [issue.week] }))]
}

/** What another page shows of an issue: never its body, which goes only to the issue's own page. */
const summaryOf = ({ week, title, titleEn }: NewsletterIssue): IssueSummary => ({ week, title, titleEn })

/** The place of the issue of an address in the list, -1 when the address is not of a published issue. */
const placeOf = (week: string[]) => (week.length === 1 ? NEWSLETTERS.findIndex((issue) => issue.week === week[0]) : -1)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { week = [] } = await params
  const marca = publicConfig().marca
  if (!week.length) {
    // The HTML is in Portuguese. With no issue the page has nothing to index yet (R7).
    const list = routeMetadata(marca, NEWSLETTER_ROUTE, TEXTS['nav.newsletter'][0], TEXTS['nl.sub'][0])
    return NEWSLETTERS.length ? list : { ...list, robots: { index: false, follow: true } }
  }
  const issue = NEWSLETTERS[placeOf(week)]
  return issue ? newsletterMetadata(marca, issue) : {}
}

export default async function Page({ params }: Props) {
  const { week = [] } = await params
  if (!week.length) return <NewsletterList issues={NEWSLETTERS.map(summaryOf)} />
  const place = placeOf(week)
  const issue = NEWSLETTERS[place]
  if (!issue) notFound()
  // Newest first: the issue of the week before comes after it in the list. Past either end of the list there is none.
  const [older, newer] = [NEWSLETTERS[place + 1], NEWSLETTERS[place - 1]]
  return <NewsletterIssuePage issue={issue} older={older && summaryOf(older)} newer={newer && summaryOf(newer)} />
}
