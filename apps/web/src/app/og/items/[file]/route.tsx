// One share image per catalog item, /og/items/<id>.png, drawn at build time (site/share.md R6;
// site/routes-and-static-export.md R3).
import { ImageResponse } from 'next/og'
import { ITEMS, itemById } from '@/lib/catalog'
import { ITEM_IMAGE_SIZE, ItemImage } from '@/features/share/item-image'
import { itemImageFiles } from '@/features/share/item-image.server'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return ITEMS.map((m) => ({ file: `${m.id}.png` }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const item = itemById((await params).file.replace(/\.png$/, ''))
  if (!item) return new Response('Not found', { status: 404 })
  const { fonts, logo } = await itemImageFiles()
  return new ImageResponse(<ItemImage item={item} logo={logo} />, { ...ITEM_IMAGE_SIZE, fonts })
}
