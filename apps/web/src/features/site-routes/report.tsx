// /report and /report/<quarter>, with their twins under /pt (operations/ecosystem-report.md R7, site/language.md R17).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EcosystemReportList, EcosystemReportPage } from '@/features/ecosystem/EcosystemReport'
import { publicConfig } from '@/lib/data.server'
import { ECOSYSTEM_REPORTS } from '@/lib/ecosystem.server'
import type { Language } from '@/lib/i18n/detect'
import { REPORT_ROUTE, pageTitle, reportRoute, routeMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ quarter?: string[] }>
}

export const reportParams = () => [{ quarter: [] as string[] }, ...ECOSYSTEM_REPORTS.map((r) => ({ quarter: [r.quarter] }))]

const reportOf = (quarter: string[]) => (quarter.length === 1 ? ECOSYSTEM_REPORTS.find((r) => r.quarter === quarter[0]) : undefined)

export async function reportPageMetadata({ params }: Props, lang: Language): Promise<Metadata> {
  const { quarter = [] } = await params
  const brand = publicConfig().brand
  const [title, description] = [pageTitle('eco.title', lang), pageTitle('eco.sub', lang)]
  if (!quarter.length) {
    const list = routeMetadata(brand, REPORT_ROUTE, title, description, undefined, lang)
    // With no published report the build takes the page out (post-build.mjs); this is for `next dev`.
    return ECOSYSTEM_REPORTS.length ? list : { ...list, robots: { index: false, follow: true } }
  }
  const r = reportOf(quarter)
  return r ? routeMetadata(brand, reportRoute(r.quarter), `${title} ${r.quarter}`, description, undefined, lang) : {}
}

export async function ReportRoute({ params }: Props) {
  const { quarter = [] } = await params
  if (!quarter.length) return <EcosystemReportList quarters={ECOSYSTEM_REPORTS.map((r) => r.quarter)} />
  const report = reportOf(quarter)
  if (!report) notFound()
  return <EcosystemReportPage report={report} />
}
