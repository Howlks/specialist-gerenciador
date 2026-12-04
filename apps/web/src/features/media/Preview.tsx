'use client'
// Preview of an item or pack: the same request without and with it, a short muted clip (optional) and the credit.
// With no preview, an empty state that says what it installs and does.
import type { Preview as PreviewData } from '@specialist-agent/core/media'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './Media.module.css'

interface Props {
  preview?: PreviewData
  id: string
  /** What it installs and does, for the empty state. */
  summary: string
  /** Title level: 3 inside the drawer (h2), 4 inside a pack card (h3). */
  level?: 3 | 4 | 5
}

export function Preview({ preview, id, summary, level = 3 }: Props) {
  const H = `h${level}` as const
  const T = useT()
  const en = T.en
  if (!preview)
    return (
      <section className={s.vazia} aria-labelledby={id}>
        <H id={id} className="h4">
          {T.t('pv.emptyH')}
        </H>
        <p>{summary}</p>
      </section>
    )
  const c = preview.credito
  const license = c.licenca === 'proprio' ? T.t('pv.own') : c.licenca
  return (
    <section className={s.secao} aria-labelledby={id}>
      <H id={id} className="h4">
        {T.t('pv.h')}
      </H>
      <p className="note">{en ? preview.tarefaEn : preview.tarefa}</p>
      <div className={s.antesDepois}>
        <figure>
          <img src={preview.antes.src} alt={en ? preview.antes.altEn : preview.antes.alt} loading="lazy" decoding="async" />
          <figcaption>{T.t('pv.before')}</figcaption>
        </figure>
        <figure>
          <img src={preview.depois.src} alt={en ? preview.depois.altEn : preview.depois.alt} loading="lazy" decoding="async" />
          <figcaption>{T.t('pv.after')}</figcaption>
        </figure>
      </div>
      {preview.clipe && (
        <video
          className={s.clipe}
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
      <p className={s.credito}>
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
