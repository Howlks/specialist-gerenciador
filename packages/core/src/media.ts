// Preview and creator videos of an item or pack, the same on the site and in the manager.
// Videos: only YouTube or Instagram. Before the click, a card with the title and the creator (on the site, over the YouTube
// thumbnail; the manager fetches none); after the click, only the official player, without autoplay. Nothing is downloaded, cut or hosted here.

export interface CreatorVideo {
  url: string
  titulo: string
  criador: string
  /** Link to the channel or the profile. */
  canal: string
  idioma?: 'pt' | 'en'
  /** When the link was checked (YYYY-MM-DD). */
  verificado: string
}

export interface PreviewImage {
  /** Always a file from the site itself, in /previas/<id>/. */
  src: string
  alt: string
  altEn: string
}

export interface Preview {
  antes: PreviewImage
  depois: PreviewImage
  /** The request made in both images. */
  tarefa: string
  tarefaEn: string
  /** Short clip without sound (up to 20 seconds). */
  clipe?: PreviewImage & { segundos: number }
  credito: { autor: string; licenca: string; fonte?: string }
}

/** The only origins that may appear in a frame (they go in the frame-src of the content policy). */
export const PLAYER_ORIGINS = ['https://www.youtube-nocookie.com', 'https://www.instagram.com'] as const

const YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/
const INSTAGRAM = /^https:\/\/www\.instagram\.com\/(p|reel)\/([\w-]{5,40})\/$/

export type Platform = 'youtube' | 'instagram'

/** Where the video is from, or null if the link is not one of the accepted ones. */
export function videoPlatform(url: unknown): Platform | null {
  const u = String(url || '')
  return YOUTUBE.test(u) ? 'youtube' : INSTAGRAM.test(u) ? 'instagram' : null
}

/** Address of the official player, without autoplay: youtube-nocookie or the Instagram embed. */
export function videoPlayer(url: unknown): string | null {
  const u = String(url || '')
  const yt = YOUTUBE.exec(u)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`
  const ig = INSTAGRAM.exec(u)
  if (ig) return `https://www.instagram.com/${ig[1]}/${ig[2]}/embed`
  return null
}

/** Videos that can be shown, the ones in the page language first. */
export function videosToShow(videos: readonly CreatorVideo[] | undefined, lang: 'pt' | 'en'): CreatorVideo[] {
  const valid = (videos || []).filter((v) => videoPlayer(v.url))
  const weight = (v: CreatorVideo) => (v.idioma === lang ? 0 : v.idioma ? 2 : 1)
  return valid.map((v, i) => ({ v, i })).sort((a, b) => weight(a.v) - weight(b.v) || a.i - b.i).map((x) => x.v)
}

/** The most videos a pack shows; the build refuses a pack with more in its own list. */
export const MAX_PACK_VIDEOS = 4

/** Videos of a pack: its own or, with none, the first one of each item (without repeats). */
export function packVideos(pack: { videos?: CreatorVideo[] }, items: readonly { videos?: CreatorVideo[] }[], lang: 'pt' | 'en', max = MAX_PACK_VIDEOS): CreatorVideo[] {
  if (pack.videos?.length) return videosToShow(pack.videos, lang).slice(0, max)
  const out: CreatorVideo[] = []
  for (const m of items) {
    const v = videosToShow(m.videos, lang)[0]
    if (v && !out.some((x) => x.url === v.url)) out.push(v)
  }
  return out.slice(0, max)
}

/** Address of a preview image: a file of the site itself, in /previas/<id>/ (the build and the manager check it). */
export const PREVIEW_IMAGE = /^\/previas\/[a-z0-9][a-z0-9._-]{0,63}\/[a-z0-9][a-z0-9._-]{0,63}\.(webp|avif|png|jpg|jpeg)$/
/** Address of a preview clip, in the same folder. */
export const PREVIEW_CLIP = /^\/previas\/[a-z0-9][a-z0-9._-]{0,63}\/[a-z0-9][a-z0-9._-]{0,63}\.(mp4|webm)$/

/** The only origin of video thumbnails: YouTube's static image host, which sets no cookie. */
export const THUMBNAIL_ORIGIN = 'https://i.ytimg.com'

/**
 * Thumbnail of a YouTube video (480x360, the 16:9 frame between two bars that `object-fit: cover` crops), or null:
 * Instagram has no public thumbnail address, so its card stays without an image.
 */
export function videoThumbnail(url: unknown): string | null {
  const yt = YOUTUBE.exec(String(url || ''))
  return yt ? `${THUMBNAIL_ORIGIN}/vi/${yt[1]}/hqdefault.jpg` : null
}
