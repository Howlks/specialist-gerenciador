import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PackPage } from '@/features/packs/PackPage'
import { PACKS, itemById, packById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { jsonLd, packJsonLd, packMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ id: string }>
}

// One static page per official pack; any other id falls into 404.html (site/pack-page.md R1).
export const dynamicParams = false

export function generateStaticParams() {
  return PACKS.map((p) => ({ id: p.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pack = packById((await params).id)
  return pack ? packMetadata(publicConfig().marca, pack) : {}
}

export default async function Page({ params }: Props) {
  const pack = packById((await params).id)
  if (!pack) notFound()
  // The trail Home, Packs, pack and the pack's items as a list (site/seo.md R20).
  const data = packJsonLd(publicConfig().marca, pack, pack.mods.flatMap((id) => itemById(id) ?? []))
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <PackPage id={pack.id} />
    </>
  )
}