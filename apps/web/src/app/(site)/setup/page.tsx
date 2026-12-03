import { MySetup } from '@/features/setup/MySetup'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/setup', 'Meu setup')

export default function Page() {
  return <MySetup />
}
