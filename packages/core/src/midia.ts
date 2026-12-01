// Preview and creator videos of an item or pack, the same on the site and in the manager.
// Videos: only YouTube or Instagram. Before the click, the page shows its own card (title and creator, without fetching
// the thumbnail); after the click, only the official player, without autoplay. Nothing is downloaded, cut or hosted here.

export interface VideoCriador {
  url: string
  titulo: string
  criador: string
  /** Link to the channel or the profile. */
  canal: string
  idioma?: 'pt' | 'en'
  /** When the link was checked (YYYY-MM-DD). */
  verificado: string
}

export interface ImagemPrevia {
  /** Always a file from the site itself, in /previas/<id>/. */
  src: string
  alt: string
  altEn: string
}

export interface Previa {
  antes: ImagemPrevia
  depois: ImagemPrevia
  /** The request made in both images. */
  tarefa: string
  tarefaEn: string
  /** Short clip without sound (up to 20 seconds). */
  clipe?: ImagemPrevia & { segundos: number }
  credito: { autor: string; licenca: string; fonte?: string }
}

/** The only origins that may appear in a frame (they go in the frame-src of the content policy). */
export const ORIGENS_PLAYER = ['https://www.youtube-nocookie.com', 'https://www.instagram.com'] as const

const YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/
const INSTAGRAM = /^https:\/\/www\.instagram\.com\/(p|reel)\/([\w-]{5,40})\/$/

export type Plataforma = 'youtube' | 'instagram'

/** Where the video is from, or null if the link is not one of the accepted ones. */
export function plataformaDoVideo(url: unknown): Plataforma | null {
  const u = String(url || '')
  return YOUTUBE.test(u) ? 'youtube' : INSTAGRAM.test(u) ? 'instagram' : null
}

/** Address of the official player, without autoplay: youtube-nocookie or the Instagram embed. */
export function playerDoVideo(url: unknown): string | null {
  const u = String(url || '')
  const yt = YOUTUBE.exec(u)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`
  const ig = INSTAGRAM.exec(u)
  if (ig) return `https://www.instagram.com/${ig[1]}/${ig[2]}/embed`
  return null
}

/** Videos that can be shown, the ones in the page language first. */
export function videosParaMostrar(videos: readonly VideoCriador[] | undefined, lang: 'pt' | 'en'): VideoCriador[] {
  const validos = (videos || []).filter((v) => playerDoVideo(v.url))
  const peso = (v: VideoCriador) => (v.idioma === lang ? 0 : v.idioma ? 2 : 1)
  return validos.map((v, i) => ({ v, i })).sort((a, b) => peso(a.v) - peso(b.v) || a.i - b.i).map((x) => x.v)
}

/** Videos of a pack: its own or, with none, the first one of each item (without repeats). */
export function videosDoPack(pack: { videos?: VideoCriador[] }, itens: readonly { videos?: VideoCriador[] }[], lang: 'pt' | 'en', max = 4): VideoCriador[] {
  if (pack.videos?.length) return videosParaMostrar(pack.videos, lang).slice(0, max)
  const out: VideoCriador[] = []
  for (const m of itens) {
    const v = videosParaMostrar(m.videos, lang)[0]
    if (v && !out.some((x) => x.url === v.url)) out.push(v)
  }
  return out.slice(0, max)
}
