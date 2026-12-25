import { MySetup } from '@/features/setup/MySetup'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/setup', 'pt')

export default function Page() {
  return <MySetup />
}
