// Preview and creator videos in the manager, with the same rules as the site: the preview images come from the site
// (never from another address), and the YouTube or Instagram player only loads after the click, without playing on its own.
import { useState } from 'react'
import { plataformaDoVideo, playerDoVideo, type Previa as TipoPrevia, type VideoCriador } from '@specialist-agent/core/midia'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { siteUrl } from '../../lib/catalog'
import { useI18n, useUi } from '../../state/context'
import s from './Midia.module.css'

const NOME = { youtube: 'YouTube', instagram: 'Instagram' } as const

export function Previa({ previa, resumo }: { previa?: TipoPrevia; resumo: string }) {
  const { t, en } = useI18n()
  const catalog = useUi((st) => st.catalog)
  if (!previa)
    return (
      <div className={s.vazia}>
        <h3>{t('pv.emptyH')}</h3>
        <p>{resumo}</p>
      </div>
    )
  const site = siteUrl(catalog).replace(/\/$/, '')
  const c = previa.credito
  return (
    <div className={s.secao}>
      <h3>{t('pv.h')}</h3>
      <p className={s.nota}>{en ? previa.tarefaEn : previa.tarefa}</p>
      <div className={s.antesDepois}>
        <figure>
          <img src={site + previa.antes.src} alt={en ? previa.antes.altEn : previa.antes.alt} loading="lazy" />
          <figcaption>{t('pv.before')}</figcaption>
        </figure>
        <figure>
          <img src={site + previa.depois.src} alt={en ? previa.depois.altEn : previa.depois.alt} loading="lazy" />
          <figcaption>{t('pv.after')}</figcaption>
        </figure>
      </div>
      {previa.clipe && <video className={s.clipe} src={site + previa.clipe.src} poster={site + previa.depois.src} muted playsInline loop controls preload="none" aria-label={en ? previa.clipe.altEn : previa.clipe.alt} />}
      <p className={s.credito}>
        {t('pv.credit', c.autor, c.licenca === 'proprio' ? t('pv.own') : c.licenca)}
        {c.fonte && (
          <>
            {' · '}
            <ExternalLink href={c.fonte}>{t('pv.source')}</ExternalLink>
          </>
        )}
      </p>
    </div>
  )
}

function CartaoVideo({ video }: { video: VideoCriador }) {
  const { t } = useI18n()
  const [tocando, setTocando] = useState(false)
  const player = playerDoVideo(video.url)
  const plataforma = plataformaDoVideo(video.url)
  if (!player || !plataforma) return null
  return (
    <figure className={s.video} data-plataforma={plataforma}>
      {tocando ? (
        <div className={s.quadro}>
          <iframe src={player} title={video.titulo} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      ) : (
        <button type="button" className={s.capa} onClick={() => setTocando(true)} aria-label={t('vd.play', video.titulo)}>
          <span className={s.play} aria-hidden="true">
            <Icon name="play" />
          </span>
          <b>{video.titulo}</b>
          <span>{video.criador}</span>
          <small>{NOME[plataforma]}</small>
        </button>
      )}
      <figcaption className={s.legenda}>
        <ExternalLink href={video.url}>{t('vd.original')}</ExternalLink>
        <span aria-hidden="true">·</span>
        <ExternalLink href={video.canal}>
          {t('vd.channel')}: {video.criador}
        </ExternalLink>
      </figcaption>
    </figure>
  )
}

export function Videos({ videos }: { videos: readonly VideoCriador[] }) {
  const { t } = useI18n()
  if (!videos.length) return null
  return (
    <div className={s.secao}>
      <h3>{t('vd.h')}</h3>
      <div className={s.videos}>
        {videos.map((v) => (
          <CartaoVideo key={v.url} video={v} />
        ))}
      </div>
      <p className={s.nota}>{t('vd.note')}</p>
    </div>
  )
}
