import { Packs } from '@/features/packs/Packs'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/packs', 'Packs')

export default function Page() {
  return <Packs />
}
