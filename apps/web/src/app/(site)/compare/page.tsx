import type { Metadata } from 'next'
import { ComparePage } from '@/features/compare/ComparePage'
import { publicConfig } from '@/lib/data.server'
import { COMPARE_ROUTE, pageTitle, routeMetadata } from '@/lib/seo'

// The items come from the query, read in the browser (?items=): the page has nothing of its own in the build, so it is
// noindex and not in the sitemap, like /pack (docs/specs/site/compare-items.md R4).
export const metadata: Metadata = { ...routeMetadata(publicConfig().marca, COMPARE_ROUTE, pageTitle('cmp.title')), robots: { index: false, follow: true } }

export default function Page() {
  return <ComparePage />
}
