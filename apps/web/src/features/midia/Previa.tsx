'use client'
// Prévia de um item ou pack: o mesmo pedido sem e com ele, um clipe curto e mudo (opcional) e o crédito.
// Sem prévia, um estado vazio que diz o que ele instala e faz.
import type { Previa as TipoPrevia } from '@specialist-agent/core/midia'
import { useT } from '@/lib/i18n/IdiomaProvider'
import s from './Midia.module.css'

interface Props {
  previa?: TipoPrevia
  id: string
  /** O que ele instala e faz, para o estado vazio. */
  resumo: string
}

export function Previa({ previa, id, resumo }: Props) {
  const T = useT()
  const en = T.en
  if (!previa)
    return (
      <section className={s.vazia} aria-labelledby={id}>
        <h3 id={id} className="h4">
          {T.t('pv.emptyH')}
        </h3>
        <p>{resumo}</p>
      </section>
    )
  const c = previa.credito
  const licenca = c.licenca === 'proprio' ? T.t('pv.own') : c.licenca
  return (
    <section className={s.secao} aria-labelledby={id}>
      <h3 id={id} className="h4">
        {T.t('pv.h')}
      </h3>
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
        {T.t('pv.credit', { a: c.autor, l: licenca })}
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
