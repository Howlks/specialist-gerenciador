'use client'
// Preview of an item or pack: the same request without and with it (a small gallery that opens in a lightbox), a short
// muted clip (optional) and the credit. With no preview, nothing shows: no empty state on the card, the pack page or the
// item drawer (site/preview-and-videos.md R8).
import type { Preview as PreviewData } from '@specialist-agent/core/media'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Gallery } from './Gallery'
import s from './Media.module.css'

interface Props {
  preview?: PreviewData
  id: string
  /** Title level: 3 inside the drawer (h2), 2 on the item page (h1), 4 inside a pack card (h3). */
  level?: 2 | 3 | 4 | 5
  /** Title look: the global small caps by default; the drawer passes its own. */
  headingClass?: string
}

export function Preview({ preview, id, level = 3, headingClass = 'h4' }: Props) {
  const H = `h${level}` as const
  const T = useT()
  const en = T.en
  if (!preview) return null
  const c = preview.credito
  const license = c.licenca === 'proprio' ? T.t('pv.own') : c.licenca
  return (
    <section className={s.section} aria-labelledby={id}>
      <H id={id} className={headingClass}>
        {T.t('pv.h')}
      </H>
      <p className="note">{en ? preview.tarefaEn : preview.tarefa}</p>
      <Gallery
        label={T.t('pv.h')}
        images={[
          { src: preview.antes.src, alt: en ? preview.antes.altEn : preview.antes.alt, caption: T.t('pv.before') },
          { src: preview.depois.src, alt: en ? preview.depois.altEn : preview.depois.alt, caption: T.t('pv.after') },
        ]}
      />
      {preview.clipe && (
        <video
          className={s.clip}
          src={preview.clipe.src}
          poster={preview.depois.src}
          muted
          playsInline
          loop
          controls
          preload="none"
          aria-label={en ? preview.clipe.altEn : preview.clipe.alt}
        />
      )}
      <p className={s.credit}>
        {T.t('pv.credit', { a: c.autor, l: license })}
        {c.fonte && (
          <>
            {' · '}
            <a className="link" href={c.fonte} target="_blank" rel="noopener">
              {T.t('pv.source')}
            </a>
          </>
        )}
      </p>
    </section>
  )
}
