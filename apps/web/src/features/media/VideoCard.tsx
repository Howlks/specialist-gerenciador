'use client'
// Creator video: before the click, the YouTube thumbnail (lazy, with no referrer; i.ytimg.com sets no cookie) with the play
// button over it, or our own cover on Instagram, which has no public thumbnail. After the click, only the official player,
// with no autoplay. The title, the channel and the original video link are always visible. Nothing is downloaded, cut or
// hosted here.
import { useState } from 'react'
import { videoPlatform, videoPlayer, videoThumbnail, type CreatorVideo } from '@specialist-agent/core/media'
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
  const thumb = videoThumbnail(video.url)
  const name = PLATFORM_NAME[platform]
  // The title is in the video's own language: it is never translated, only marked.
  const lang = video.language === 'en' ? 'en' : video.language === 'pt' ? 'pt-BR' : undefined
  return (
    <figure className={s.video} data-platform={platform}>
      <div className={s.screen}>
        {playing ? (
          <iframe src={player} title={video.title} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <button type="button" className={s.cover} onClick={() => setPlaying(true)} aria-label={T.t('vd.play', { t: video.title })}>
            {thumb ? (
              <img src={thumb} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" width={480} height={360} />
            ) : (
              <span className={s.platformCover} aria-hidden="true">
                {name}
              </span>
            )}
            <span className={s.playButton} aria-hidden="true">
              <Icon name="play" />
            </span>
          </button>
        )}
      </div>
      <figcaption className={s.caption}>
        <b className={s.title} lang={lang}>
          {video.title}
        </b>
        <span className={s.meta}>
          <a className={s.channel} href={video.channel} target="_blank" rel="noopener" aria-label={`${T.t('vd.channel')}: ${video.creator}`} title={video.creator}>
            {video.creator}
          </a>
          {video.language && (
            <span className={s.lang}>
              <span aria-hidden="true">{video.language.toUpperCase()}</span>
              <span className="sr">{T.t(video.language === 'en' ? 'vd.inEn' : 'vd.inPt')}</span>
            </span>
          )}
          <a className={s.original} href={video.url} target="_blank" rel="noopener">
            {T.t('vd.original', { p: name })}
            <Icon name="ext" />
          </a>
        </span>
      </figcaption>
    </figure>
  )
}

/** List of creator videos, with the notice that the player only loads on click. */
export function Videos({ videos, id, level = 3, heading = true }: { videos: readonly CreatorVideo[]; id: string; level?: 2 | 3 | 4 | 5; heading?: boolean }) {
  const T = useT()
  const H = `h${level}` as const
  if (!videos.length) return null
  return (
    <section className={s.section} aria-labelledby={heading ? id : undefined} aria-label={heading ? undefined : T.t('vd.h')}>
      {heading && (
        <H id={id} className="h4">
          {T.t('vd.h')}
        </H>
      )}
      <div className={s.videos}>
        {videos.map((v) => (
          <VideoCard key={v.url} video={v} />
        ))}
      </div>
      <p className={s.privacy}>{T.t('vd.note')}</p>
    </section>
  )
}
