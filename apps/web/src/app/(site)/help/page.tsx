import { Help } from '@/features/help/Help'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/help', 'en')

export default function Page() {
  return <Help />
}
