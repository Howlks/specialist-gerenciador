// /packs and /packs/<id>, with their twins under /pt (site/pack-page.md R1, site/language.md R17).
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PackPage } from '@/features/packs/PackPage'
import { Packs } from '@/features/packs/Packs'
import { PACKS, itemById, packById } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { jsonLd, packJsonLd, packMetadata, packsJsonLd } from '@/lib/seo'

interface Props {
  params: Promise<{ id: string }>
}

export const packParams = () => PACKS.map((p) => ({ id: p.id }))

export async function packPageMetadata({ params }: Props, lang: Language): Promise<Metadata> {
  const pack = packById((await params).id)
  return pack ? packMetadata(publicConfig().brand, pack, lang) : {}
}

export async function PackRoute({ params, lang }: Props & { lang: Language }) {
  const pack = packById((await params).id)
  if (!pack) notFound()
  // The trail Home, Packs, pack and the pack's items as a list (site/seo.md R20).
  const data = packJsonLd(publicConfig().brand, pack, pack.mods.flatMap((id) => itemById(id) ?? []), lang)
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <PackPage id={pack.id} />
    </>
  )
}

export function PacksRoute({ lang }: { lang: Language }) {
  // Every official pack as a list, for search engines and AI assistants (site/seo.md R20).
  const data = packsJsonLd(publicConfig().brand, PACKS, lang)
  return (
    <>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />}
      <Packs />
    </>
  )
}
