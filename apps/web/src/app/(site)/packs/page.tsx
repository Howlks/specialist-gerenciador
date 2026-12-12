import { Packs } from '@/features/packs/Packs'
import { PACKS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { jsonLd, packsJsonLd, pageTitle, routeMetadata } from '@/lib/seo'

const marca = publicConfig().marca

export const metadata = routeMetadata(marca, '/packs', pageTitle('nav.packs'))

// Every official pack as a list, for search engines and AI assistants (site/seo.md R20).
const data = packsJsonLd(marca, PACKS)

export default function Page() {
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <Packs />
    </>
  )
}
