import { MySetup } from '@/features/setup/MySetup'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/setup', 'en')

export default function Page() {
  return <MySetup />
}
