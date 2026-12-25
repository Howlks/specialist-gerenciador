import { ComparePage } from '@/features/compare/ComparePage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/compare', 'en')

export default function Page() {
  return <ComparePage />
}
