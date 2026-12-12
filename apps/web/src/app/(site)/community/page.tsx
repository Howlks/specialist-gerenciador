import { CommunityHub } from '@/features/community/CommunityHub'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/community', pageTitle('nav.community'))

export default function Page() {
  return <CommunityHub />
}
