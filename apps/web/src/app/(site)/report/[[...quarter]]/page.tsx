import { reportPageMetadata, reportParams, ReportRoute } from '@/features/site-routes/report'

interface Props {
  params: Promise<{ quarter?: string[] }>
}

// The list and the reports in one route, like the newsletter: the static export refuses a dynamic route with no page.
// With no published report, post-build.mjs takes the page out of the export (operations/ecosystem-report.md R7).
export const dynamicParams = false

export const generateStaticParams = reportParams

export const generateMetadata = (props: Props) => reportPageMetadata(props, 'en')

export default function Page(props: Props) {
  return ReportRoute(props)
}
