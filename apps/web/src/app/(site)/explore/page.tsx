import { Explore } from '@/features/explore/Explore'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/explore', pageTitle('nav.explore'))

export default function Page() {
  return <Explore />
}
