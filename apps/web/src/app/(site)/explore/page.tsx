import { Explore } from '@/features/explore/Explore'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/explore', 'Explorar')

export default function Page() {
  return <Explore />
}
