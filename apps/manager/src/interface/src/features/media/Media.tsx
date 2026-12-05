// Preview and creator videos in the manager, with the same rules as the site: the preview images come from the site
// (never from another address), and the YouTube or Instagram player only loads after the click, without playing on its own.
// The YouTube thumbnail only shows with the feed switch `app.videoThumbnails` on; off, the card is our own text card.
import { useState } from 'react'
import { PREVIEW_CLIP, PREVIEW_IMAGE, videoPlatform, videoPlayer, videoThumbnail, type Preview as PreviewData, type CreatorVideo } from '@specialist-agent/core/media'
import { SITE_ORIGIN, videoThumbnailsOn } from '../../../../shared/site'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { cx } from '../../lib/format'
import { useI18n, useUi } from '../../state/context'
import s from './Media.module.css'

const NAME = { youtube: 'YouTube', instagram: 'Instagram' } as const

/** A preview file is a path of the site in /previas/<id>/, the build's check: nothing else goes after the origin. */
const isFile = (re: RegExp, x: { src?: unknown } | undefined) => !!x && typeof x.src === 'string' && re.test(x.src)

export function Preview({ preview, summary }: { preview?: PreviewData; summary: string }) {
  const { t, en } = useI18n()
  if (!preview || !isFile(PREVIEW_IMAGE, preview.antes) || !isFile(PREVIEW_IMAGE, preview.depois))
    return (
      <div className={s.empty}>
        <h3>{t('pv.emptyH')}</h3>
        <p>{summary}</p>
      </div>
    )
  // The same origin as the content policy (img-src and media-src), never the catalog's `site`.
  const site = SITE_ORIGIN
  const clip = isFile(PREVIEW_CLIP, preview.clipe) ? preview.clipe : undefined
  const c = preview.credito
  return (
    <div className={s.section}>
      <h3>{t('pv.h')}</h3>
      <p className={s.note}>{en ? preview.tarefaEn : preview.tarefa}</p>
      <div className={s.beforeAfter}>
        <figure>
          <img src={site + preview.antes.src} alt={en ? preview.antes.altEn : preview.antes.alt} loading="lazy" />
          <figcaption>{t('pv.before')}</figcaption>
        </figure>
        <figure>
          <img src={site + preview.depois.src} alt={en ? preview.depois.altEn : preview.depois.alt} loading="lazy" />
          <figcaption>{t('pv.after')}</figcaption>
        </figure>
      </div>
      {clip && <video className={s.clip} src={site + clip.src} poster={site + preview.depois.src} muted playsInline loop controls preload="none" aria-label={en ? clip.altEn : clip.alt} />}
      <p className={s.credit}>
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

function VideoCard({ video }: { video: CreatorVideo }) {
  const { t } = useI18n()
  const thumbsOn = useUi((st) => videoThumbnailsOn(st.feed))
  const [playing, setPlaying] = useState(false)
  // A thumbnail that does not load (the content policy of a window opened before the switch went on) gives the text card.
  const [thumbFailed, setThumbFailed] = useState(false)
  const player = videoPlayer(video.url)
  const platform = videoPlatform(video.url)
  if (!player || !platform) return null
  // Only with the owner's switch on (drawer-and-media.md R27); Instagram has no thumbnail.
  const thumb = thumbsOn && !thumbFailed ? videoThumbnail(video.url) : null
  // The title stays in the video's own language: it is never translated, only marked.
  const lang = video.idioma === 'en' ? 'en' : video.idioma === 'pt' ? 'pt-BR' : undefined
  return (
    <figure className={s.video} data-plataforma={platform}>
      {playing ? (
        <div className={s.frame}>
          <iframe src={player} title={video.titulo} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      ) : (
        <button type="button" className={cx(s.cover, thumb && s.withThumb)} onClick={() => setPlaying(true)} aria-label={t('vd.play', video.titulo)}>
          {thumb && <img className={s.thumb} src={thumb} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" width={480} height={360} onError={() => setThumbFailed(true)} />}
          <span className={s.play} aria-hidden="true">
            <Icon name="play" />
          </span>
          <b lang={lang}>{video.titulo}</b>
          <span>{video.criador}</span>
          <small>{NAME[platform]}</small>
        </button>
      )}
      <figcaption className={s.caption}>
        {(video.idioma === 'pt' || video.idioma === 'en') && (
          <span className={s.lang}>
            <span aria-hidden="true">{video.idioma === 'en' ? 'EN' : 'PT'}</span>
            <span className={s.sr}>{t(video.idioma === 'en' ? 'vd.inEn' : 'vd.inPt')}</span>
          </span>
        )}
        <ExternalLink href={video.url}>{t('vd.original')}</ExternalLink>
        <span aria-hidden="true">·</span>
        <ExternalLink href={video.canal}>
          {t('vd.channel')}: {video.criador}
        </ExternalLink>
      </figcaption>
    </figure>
  )
}

export function Videos({ videos }: { videos: readonly CreatorVideo[] }) {
  const { t } = useI18n()
  if (!videos.length) return null
  return (
    <div className={s.section}>
      <h3>{t('vd.h')}</h3>
      <div className={s.videos}>
        {videos.map((v) => (
          <VideoCard key={v.url} video={v} />
        ))}
      </div>
      <p className={s.note}>{t('vd.note')}</p>
    </div>
  )
}
