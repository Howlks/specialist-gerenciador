'use client'
// Creator video: before the click, our own card with the title and the creator (nothing is fetched from YouTube or
// Instagram, not even the thumbnail). After the click, only the official player, with no autoplay. The original video link
// and the channel link are always visible. Nothing is downloaded, cut or hosted here.
import { useState } from 'react'
import { videoPlatform, videoPlayer, type CreatorVideo } from '@specialist-agent/core/media'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import s from './Media.module.css'

const PLATFORM_NAME = { youtube: 'YouTube', instagram: 'Instagram' } as const

export function VideoCard({ video }: { video: CreatorVideo }) {
  const T = useT()
  const [playing, setPlaying] = useState(false)
  const player = videoPlayer(video.url)
  const platform = videoPlatform(video.url)
  if (!player || !platform) return null
  return (
    <figure className={s.video} data-platform={platform}>
      {playing ? (
        <div className={s.frame}>
          <iframe src={player} title={video.titulo} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      ) : (
        <button type="button" className={s.cover} onClick={() => setPlaying(true)} aria-label={T.t('vd.play', { t: video.titulo })}>
          <span className={s.playButton} aria-hidden="true">
            <Icon name="play" />
          </span>
          <b>{video.titulo}</b>
          <span className={s.creator}>{video.criador}</span>
          <small>{PLATFORM_NAME[platform]}</small>
        </button>
      )}
      <figcaption className={s.caption}>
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
export function Videos({ videos, id, level = 3 }: { videos: readonly CreatorVideo[]; id: string; level?: 3 | 4 | 5 }) {
  const T = useT()
  const H = `h${level}` as const
  if (!videos.length) return null
  return (
    <section className={s.section} aria-labelledby={id}>
      <H id={id} className="h4">
        {T.t('vd.h')}
      </H>
      <div className={s.videos}>
        {videos.map((v) => (
          <VideoCard key={v.url} video={v} />
        ))}
      </div>
      <p className="note">{T.t('vd.note')}</p>
    </section>
  )
}
