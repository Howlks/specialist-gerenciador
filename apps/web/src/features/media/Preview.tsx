'use client'
// Preview of an item or pack: the same request without and with it, a short muted clip (optional) and the credit.
// With no preview, an empty state that says what it installs and does.
import type { Preview as PreviewData } from '@specialist-agent/core/media'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './Media.module.css'

interface Props {
  previa?: PreviewData
  id: string
  /** What it installs and does, for the empty state. */
  resumo: string
  /** Title level: 3 inside the drawer (h2), 4 inside a pack card (h3). */
  nivel?: 3 | 4 | 5
}

export function Preview({ previa, id, resumo, nivel = 3 }: Props) {
  const H = `h${nivel}` as const
  const T = useT()
  const en = T.en
  if (!previa)
    return (
      <section className={s.vazia} aria-labelledby={id}>
        <H id={id} className="h4">
          {T.t('pv.emptyH')}
        </H>
        <p>{resumo}</p>
      </section>
    )
  const c = previa.credito
  const license = c.licenca === 'proprio' ? T.t('pv.own') : c.licenca
  return (
    <section className={s.secao} aria-labelledby={id}>
      <H id={id} className="h4">
        {T.t('pv.h')}
      </H>
      <p className="note">{en ? previa.tarefaEn : previa.tarefa}</p>
      <div className={s.antesDepois}>
        <figure>
          <img src={previa.antes.src} alt={en ? previa.antes.altEn : previa.antes.alt} loading="lazy" decoding="async" />
          <figcaption>{T.t('pv.before')}</figcaption>
        </figure>
        <figure>
          <img src={previa.depois.src} alt={en ? previa.depois.altEn : previa.depois.alt} loading="lazy" decoding="async" />
          <figcaption>{T.t('pv.after')}</figcaption>
        </figure>
      </div>
      {previa.clipe && (
        <video
          className={s.clipe}
          src={previa.clipe.src}
          poster={previa.depois.src}
          muted
          playsInline
          loop
          controls
          preload="none"
          aria-label={en ? previa.clipe.altEn : previa.clipe.alt}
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
