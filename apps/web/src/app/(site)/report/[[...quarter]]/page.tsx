import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EcosystemReportList, EcosystemReportPage } from '@/features/ecosystem/EcosystemReport'
import { publicConfig } from '@/lib/data.server'
import { ECOSYSTEM_REPORTS } from '@/lib/ecosystem.server'
import { REPORT_ROUTE, pageTitle, reportRoute, routeMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ quarter?: string[] }>
}

// The list and the reports in one route, like the newsletter: the static export refuses a dynamic route with no page.
export const dynamicParams = false

export function generateStaticParams() {
  return [{ quarter: [] as string[] }, ...ECOSYSTEM_REPORTS.map((r) => ({ quarter: [r.quarter] }))]
}

const reportOf = (quarter: string[]) => (quarter.length === 1 ? ECOSYSTEM_REPORTS.find((r) => r.quarter === quarter[0]) : undefined)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { quarter = [] } = await params
  const brand = publicConfig().brand
  if (!quarter.length) {
    const list = routeMetadata(brand, REPORT_ROUTE, pageTitle('eco.title'), pageTitle('eco.sub'))
    // With no published report the page has nothing to index yet.
    return ECOSYSTEM_REPORTS.length ? list : { ...list, robots: { index: false, follow: true } }
  }
  const r = reportOf(quarter)
  return r ? routeMetadata(brand, reportRoute(r.quarter), `${pageTitle('eco.title')} ${r.quarter}`, pageTitle('eco.sub')) : {}
}

export default async function Page({ params }: Props) {
  const { quarter = [] } = await params
  if (!quarter.length) return <EcosystemReportList quarters={ECOSYSTEM_REPORTS.map((r) => r.quarter)} />
  const report = reportOf(quarter)
  if (!report) notFound()
  return <EcosystemReportPage report={report} />
}
