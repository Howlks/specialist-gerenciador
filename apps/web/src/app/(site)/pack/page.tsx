import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/pack', 'en')

export default function Page() {
  return <ReceivedPack />
}
