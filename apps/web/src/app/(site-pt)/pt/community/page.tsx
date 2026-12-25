import { CommunityHub } from '@/features/community/CommunityHub'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/community', 'pt')

export default function Page() {
  return <CommunityHub />
}
