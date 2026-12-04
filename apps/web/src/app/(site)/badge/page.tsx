import { Seal } from '@/features/seal/Seal'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/badge','Selo para o README')

export default function Page() {
  return <Seal />
}
