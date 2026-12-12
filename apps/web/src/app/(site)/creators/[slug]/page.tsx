import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CreatorPage } from '@/features/community/CreatorPage'
import { CREATOR_PAGES, creatorBySlug } from '@/features/community/creator-pages'
import { publicConfig } from '@/lib/data.server'
import { creatorMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ slug: string }>
}

// One static page per creator of the catalog videos; any other name falls into 404.html (site/creator-page.md R1).
export const dynamicParams = false

export function generateStaticParams() {
  return CREATOR_PAGES.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = creatorBySlug((await params).slug)
  return page ? creatorMetadata(publicConfig().marca, page.slug, page.creator) : {}
}

export default async function Page({ params }: Props) {
  const page = creatorBySlug((await params).slug)
  if (!page) notFound()
  return <CreatorPage slug={page.slug} />
}
