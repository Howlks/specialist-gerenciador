import { Recommended } from '@/features/recommended/Recommended'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, RECOMMENDED_ROUTE, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().brand, RECOMMENDED_ROUTE, pageTitle('title.recommended'))

export default function Page() {
  return <Recommended />
}
