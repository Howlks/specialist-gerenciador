import { Seal } from '@/features/seal/Seal'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/badge', 'en')

export default function Page() {
  return <Seal />
}
