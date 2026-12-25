// /creators/<name> and /pt/creators/<name> (site/creator-page.md R1, site/language.md R17).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CreatorPage } from '@/features/community/CreatorPage'
import { CREATOR_PAGES, creatorBySlug } from '@/features/community/creator-pages'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { creatorMetadata } from '@/lib/seo'

interface Props {
  params: Promise<{ slug: string }>
}

export const creatorParams = () => CREATOR_PAGES.map((p) => ({ slug: p.slug }))

export async function creatorPageMetadata({ params }: Props, lang: Language): Promise<Metadata> {
  const page = creatorBySlug((await params).slug)
  return page ? creatorMetadata(publicConfig().brand, page.slug, page.creator, lang) : {}
}

export async function CreatorRoute({ params }: Props) {
  const page = creatorBySlug((await params).slug)
  if (!page) notFound()
  return <CreatorPage slug={page.slug} />
}
