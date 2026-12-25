import { PacksRoute } from '@/features/site-routes/pack'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/packs', 'pt')

export default function Page() {
  return <PacksRoute lang="pt" />
}
