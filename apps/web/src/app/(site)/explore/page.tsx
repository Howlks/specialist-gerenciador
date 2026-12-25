import { Explore } from '@/features/explore/Explore'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/explore', 'en')

export default function Page() {
  return <Explore />
}
