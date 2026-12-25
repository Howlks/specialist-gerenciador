import { ComparePage } from '@/features/compare/ComparePage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/compare', 'pt')

export default function Page() {
  return <ComparePage />
}
