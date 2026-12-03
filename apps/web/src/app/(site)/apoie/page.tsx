import { Support } from '@/features/support/Support'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/apoie', 'Apoie')

export default function Page() {
  return <Support />
}
