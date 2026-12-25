// The share image of each page people pass on, /og/pages/<page>.png, drawn at build time (site/share.md R10;
// site/routes-and-static-export.md R3).
import { ImageResponse } from 'next/og'
import { PAGE_IMAGES, type ImagePage } from '@/lib/seo'
import { ITEM_IMAGE_SIZE, PageImage } from '@/features/share/item-image'
import { itemImageFiles } from '@/features/share/item-image.server'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return PAGE_IMAGES.map((page) => ({ file: `${page}.png` }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const page = (await params).file.replace(/\.png$/, '') as ImagePage
  if (!PAGE_IMAGES.includes(page)) return new Response('Not found', { status: 404 })
  const { fonts, logo } = await itemImageFiles()
  return new ImageResponse(<PageImage page={page} logo={logo} />, { ...ITEM_IMAGE_SIZE, fonts })
}
