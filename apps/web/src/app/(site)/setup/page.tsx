import { MySetup } from '@/features/setup/MySetup'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/setup', pageTitle('nav.setup'))

export default function Page() {
  return <MySetup />
}
