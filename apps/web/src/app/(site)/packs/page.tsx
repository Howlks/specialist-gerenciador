import { PacksRoute } from '@/features/site-routes/pack'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/packs', 'en')

export default function Page() {
  return <PacksRoute lang="en" />
}
