import { Seal } from '@/features/seal/Seal'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/badge', 'pt')

export default function Page() {
  return <Seal />
}
