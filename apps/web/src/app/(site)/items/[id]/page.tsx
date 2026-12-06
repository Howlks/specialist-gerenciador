import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ItemPage } from '@/features/items/ItemPage'
import { ITEMS, itemById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { itemMetadata } from '@/lib/seo'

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
  return <ItemPage id={item.id} />
}
