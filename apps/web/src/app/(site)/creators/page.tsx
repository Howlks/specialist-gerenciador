import { CreatorsIndex } from '@/features/community/CreatorsIndex'
import { publicConfig } from '@/lib/data.server'
import { CREATORS_ROUTE, pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().brand, CREATORS_ROUTE, pageTitle('cr.title'))

export default function Page() {
  return <CreatorsIndex />
}
