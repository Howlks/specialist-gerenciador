import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SecurityReport, reportMetadata } from '@/features/security/SecurityReport'
import { ITEMS, itemById } from '@/lib/catalog'

interface Props {
  params: Promise<{ id: string }>
}

// The report of each catalog item (site/security-and-seals.md R20); any other id falls into 404.html.
export const dynamicParams = false

export function generateStaticParams() {
  return ITEMS.map((m) => ({ id: m.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = itemById((await params).id)
  return item ? reportMetadata(item, 'en') : {}
}

export default async function Page({ params }: Props) {
  const item = itemById((await params).id)
  if (!item) notFound()
  return <SecurityReport item={item} lang="en" />
}