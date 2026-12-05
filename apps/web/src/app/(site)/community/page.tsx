import { CommunityHub } from '@/features/community/CommunityHub'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/community', 'Comunidade')

export default function Page() {
  return <CommunityHub />
}
