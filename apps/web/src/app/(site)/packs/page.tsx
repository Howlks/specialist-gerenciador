import { Packs } from '@/features/packs/Packs'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/packs', pageTitle('nav.packs'))

export default function Page() {
  return <Packs />
}
