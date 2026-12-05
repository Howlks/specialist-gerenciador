import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PackPage } from '@/features/packs/PackPage'
import { PACKS, packById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { packMetadata } from '@/lib/seo'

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
  return <PackPage id={pack.id} />
}