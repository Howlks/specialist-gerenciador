import type { Metadata } from 'next'
import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { publicConfig } from '@/lib/data.server'
import { routeMetadata } from '@/lib/seo'

// The code is read in the browser (?c=): the page has nothing of its own in the build, so it is noindex and not in the sitemap.
export const metadata: Metadata = { ...routeMetadata(publicConfig().marca, '/pack', 'Pack compartilhado'), robots: { index: false, follow: true } }

export default function Page() {
  return <ReceivedPack />
}
