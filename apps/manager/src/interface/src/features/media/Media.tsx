// Preview and creator videos in the manager, with the same rules as the site: the preview images come from the site
// (never from another address), and the YouTube or Instagram player only loads after the click, without playing on its own.
import { useState } from 'react'
import { PREVIEW_CLIP, PREVIEW_IMAGE, videoPlatform, videoPlayer, type Preview as PreviewData, type CreatorVideo } from '@specialist-agent/core/media'
import { SITE_ORIGIN } from '../../../../shared/site'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { useI18n } from '../../state/context'
import s from './Media.module.css'

const NAME = { youtube: 'YouTube', instagram: 'Instagram' } as const

/** A preview file is a path of the site in /previas/<id>/, the build's check: nothing else goes after the origin. */
const isFile = (re: RegExp, x: { src?: unknown } | undefined) => !!x && typeof x.src === 'string' && re.test(x.src)

export function Preview({ previa, resumo }: { previa?: PreviewData; resumo: string }) {
  const { t, en } = useI18n()
  if (!previa || !isFile(PREVIEW_IMAGE, previa.antes) || !isFile(PREVIEW_IMAGE, previa.depois))
    return (
      <div className={s.vazia}>
        <h3>{t('pv.emptyH')}</h3>
        <p>{resumo}</p>
      </div>
    )
  // The same origin as the content policy (img-src and media-src), never the catalog's `site`.
  const site = SITE_ORIGIN
  const clip = isFile(PREVIEW_CLIP, previa.clipe) ? previa.clipe : undefined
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
      {clip && <video className={s.clipe} src={site + clip.src} poster={site + previa.depois.src} muted playsInline loop controls preload="none" aria-label={en ? clip.altEn : clip.alt} />}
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

function VideoCard({ video }: { video: CreatorVideo }) {
  const { t } = useI18n()
  const [playing, setPlaying] = useState(false)
  const player = videoPlayer(video.url)
  const platform = videoPlatform(video.url)
  if (!player || !platform) return null
  return (
    <figure className={s.video} data-plataforma={platform}>
      {playing ? (
        <div className={s.quadro}>
          <iframe src={player} title={video.titulo} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      ) : (
        <button type="button" className={s.capa} onClick={() => setPlaying(true)} aria-label={t('vd.play', video.titulo)}>
          <span className={s.play} aria-hidden="true">
            <Icon name="play" />
          </span>
          <b>{video.titulo}</b>
          <span>{video.criador}</span>
          <small>{NAME[platform]}</small>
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

export function Videos({ videos }: { videos: readonly CreatorVideo[] }) {
  const { t } = useI18n()
  if (!videos.length) return null
  return (
    <div className={s.secao}>
      <h3>{t('vd.h')}</h3>
      <div className={s.videos}>
        {videos.map((v) => (
          <VideoCard key={v.url} video={v} />
        ))}
      </div>
      <p className={s.nota}>{t('vd.note')}</p>
    </div>
  )
}
