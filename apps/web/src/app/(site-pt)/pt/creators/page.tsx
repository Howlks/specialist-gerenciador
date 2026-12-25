import { CreatorsIndex } from '@/features/community/CreatorsIndex'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/creators', 'pt')

export default function Page() {
  return <CreatorsIndex />
}
