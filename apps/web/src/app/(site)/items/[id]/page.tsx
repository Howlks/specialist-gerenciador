import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ItemPage } from '@/features/items/ItemPage'
import { ITEMS, itemById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { itemJsonLd, itemMetadata, jsonLd } from '@/lib/seo'

interface Props {
  params: Promise<{ id: string }>
}

// One static page per catalog item; any other id falls into 404.html (site/item-page.md R1).
export const dynamicParams = false

export function generateStaticParams() {
  return ITEMS.map((m) => ({ id: m.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = itemById((await params).id)
  return item ? itemMetadata(publicConfig().marca, item) : {}
}

export default async function Page({ params }: Props) {
  const item = itemById((await params).id)
  if (!item) notFound()
  // The trail Home, Explore, item and the project with its repository and license (site/seo.md R20).
  const data = itemJsonLd(publicConfig().marca, item)
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <ItemPage id={item.id} />
    </>
  )
}
