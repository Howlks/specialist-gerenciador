import { HowItWorks } from '@/features/how-it-works/HowItWorks'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

export const metadata = routeMetadata(publicConfig().marca, '/how-it-works','Como funciona')

export default function Page() {
  return <HowItWorks />
}
