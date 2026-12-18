import { Seal } from '@/features/seal/Seal'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().brand, '/badge', pageTitle('title.seal'))

export default function Page() {
  return <Seal />
}
