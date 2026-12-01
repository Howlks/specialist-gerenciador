'use client'
// Creator video: before the click, our own card with the title and the creator (nothing is fetched from YouTube or
// Instagram, not even the thumbnail). After the click, only the official player, with no autoplay. The original video link
// and the channel link are always visible. Nothing is downloaded, cut or hosted here.
import { useState } from 'react'
import { plataformaDoVideo, playerDoVideo, type VideoCriador } from '@specialist-agent/core/midia'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import s from './Midia.module.css'

const NOME_PLATAFORMA = { youtube: 'YouTube', instagram: 'Instagram' } as const

export function CartaoVideo({ video }: { video: VideoCriador }) {
  const T = useT()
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
        <button type="button" className={s.capa} onClick={() => setTocando(true)} aria-label={T.t('vd.play', { t: video.titulo })}>
          <span className={s.botaoPlay} aria-hidden="true">
            <Icone nome="play" />
          </span>
          <b>{video.titulo}</b>
          <span className={s.criador}>{video.criador}</span>
          <small>{NOME_PLATAFORMA[plataforma]}</small>
        </button>
      )}
      <figcaption className={s.legenda}>
        <a className="link" href={video.url} target="_blank" rel="noopener">
          {T.t('vd.original')}
        </a>
        <span aria-hidden="true">·</span>
        <a className="link" href={video.canal} target="_blank" rel="noopener">
          {T.t('vd.channel')}: {video.criador}
        </a>
      </figcaption>
    </figure>
  )
}

/** List of creator videos, with the notice that the player only loads on click. */
export function Videos({ videos, id, nivel = 3 }: { videos: readonly VideoCriador[]; id: string; nivel?: 3 | 4 | 5 }) {
  const T = useT()
  const H = `h${nivel}` as const
  if (!videos.length) return null
  return (
    <section className={s.secao} aria-labelledby={id}>
      <H id={id} className="h4">
        {T.t('vd.h')}
      </H>
      <div className={s.videos}>
        {videos.map((v) => (
          <CartaoVideo key={v.url} video={v} />
        ))}
      </div>
      <p className="note">{T.t('vd.note')}</p>
    </section>
  )
}
