import { Help } from '@/features/help/Help'
import { publicConfig } from '@/lib/data.server'
import { HELP_ROUTE, pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().brand, HELP_ROUTE, pageTitle('help.title'))

export default function Page() {
  return <Help />
}
