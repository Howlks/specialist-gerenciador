import { CommunityHub } from '@/features/community/CommunityHub'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/community', 'en')

export default function Page() {
  return <CommunityHub />
}
