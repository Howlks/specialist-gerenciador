import { HowItWorks } from '@/features/how-it-works/HowItWorks'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/how-it-works', 'pt')

export default function Page() {
  return <HowItWorks />
}
