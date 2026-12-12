import { Support } from '@/features/support/Support'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/support', pageTitle('title.support'))

export default function Page() {
  return <Support />
}
