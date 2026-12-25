// /items/<id> and /pt/items/<id> (site/item-page.md R1, site/language.md R17).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ItemPage } from '@/features/items/ItemPage'
import { ITEMS, itemById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { itemJsonLd, itemMetadata, jsonLd } from '@/lib/seo'

interface Props {
  params: Promise<{ id: string }>
}

export const itemParams = () => ITEMS.map((m) => ({ id: m.id }))

export async function itemPageMetadata({ params }: Props, lang: Language): Promise<Metadata> {
  const item = itemById((await params).id)
  return item ? itemMetadata(publicConfig().brand, item, lang) : {}
}

export async function ItemRoute({ params, lang }: Props & { lang: Language }) {
  const item = itemById((await params).id)
  if (!item) notFound()
  // The trail Home, Explore, item and the project with its repository and license (site/seo.md R20).
  const data = itemJsonLd(publicConfig().brand, item, lang)
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <ItemPage id={item.id} />
    </>
  )
}
