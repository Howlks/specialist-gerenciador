import { Support } from '@/features/support/Support'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/support', 'en')

export default function Page() {
  return <Support />
}
