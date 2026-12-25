import { Recommended } from '@/features/recommended/Recommended'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/recommended', 'pt')

export default function Page() {
  return <Recommended />
}
