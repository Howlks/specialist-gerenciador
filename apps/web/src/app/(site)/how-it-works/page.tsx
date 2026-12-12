import { HowItWorks } from '@/features/how-it-works/HowItWorks'
import { publicConfig } from '@/lib/data.server'
import { pageTitle, routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/how-it-works', pageTitle('nav.how'))

export default function Page() {
  return <HowItWorks />
}
