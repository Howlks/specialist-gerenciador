'use client'
// On a pack card: the real example of that pack, with its poster, the honest caption and the link to the page. The link is
// the title (its name is what the card shows) and it covers the whole card, so the card is one click.
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { exampleCaption, exampleClip, exampleForPack, exampleHref, madeWithPack } from './examples'
import s from './PackExample.module.css'

export function PackExample({ packId }: { packId: string }) {
  const T = useT()
  const x = exampleForPack(packId)
  if (!x) return null
  const title = T.t(x.title)
  const clip = exampleClip(x.slug, T.lang)
  return (
    <div className={s.example}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the poster is a static file of the export */}
      <img src={clip.poster} alt="" width={clip.width} height={clip.height} loading="lazy" decoding="async" />
      <span className={s.text}>
        <span className={s.kicker}>{T.t(madeWithPack(x) ? 'xmp.packMade' : 'xmp.packRelated')}</span>
        <a className={s.title} href={exampleHref(x.slug, T.lang)}>
          {title}
          <Icon name="ext" />
        </a>
        <span className={s.made}>{exampleCaption(x, T)}</span>
      </span>
    </div>
  )
}
