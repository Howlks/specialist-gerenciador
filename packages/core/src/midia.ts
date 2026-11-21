// Prévia e vídeos de criadores de um item ou pack, iguais no site e no gerenciador.
// Vídeos: só YouTube ou Instagram. Antes do clique, a página mostra um cartão próprio (título e criador, sem buscar
// a miniatura); depois do clique, só o player oficial, sem tocar sozinho. Nada é baixado, cortado ou hospedado aqui.

export interface VideoCriador {
  url: string
  titulo: string
  criador: string
  /** Link do canal ou do perfil. */
  canal: string
  idioma?: 'pt' | 'en'
  /** Quando o link foi conferido (AAAA-MM-DD). */
  verificado: string
}

export interface ImagemPrevia {
  /** Sempre um arquivo do próprio site, em /previas/<id>/. */
  src: string
  alt: string
  altEn: string
}

export interface Previa {
  antes: ImagemPrevia
  depois: ImagemPrevia
  /** O pedido feito nas duas imagens. */
  tarefa: string
  tarefaEn: string
  /** Clipe curto e sem som (até 20 segundos). */
  clipe?: ImagemPrevia & { segundos: number }
  credito: { autor: string; licenca: string; fonte?: string }
}

/** As únicas origens que podem aparecer num frame (vão no frame-src da política de conteúdo). */
export const ORIGENS_PLAYER = ['https://www.youtube-nocookie.com', 'https://www.instagram.com'] as const

const YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/
const INSTAGRAM = /^https:\/\/www\.instagram\.com\/(p|reel)\/([\w-]{5,40})\/$/

export type Plataforma = 'youtube' | 'instagram'

/** De onde é o vídeo, ou null se o link não é um dos aceitos. */
export function plataformaDoVideo(url: unknown): Plataforma | null {
  const u = String(url || '')
  return YOUTUBE.test(u) ? 'youtube' : INSTAGRAM.test(u) ? 'instagram' : null
}

/** Endereço do player oficial, sem tocar sozinho: youtube-nocookie ou o embed do Instagram. */
export function playerDoVideo(url: unknown): string | null {
  const u = String(url || '')
  const yt = YOUTUBE.exec(u)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`
  const ig = INSTAGRAM.exec(u)
  if (ig) return `https://www.instagram.com/${ig[1]}/${ig[2]}/embed`
  return null
}

/** Vídeos que dá para mostrar, os do idioma da página primeiro. */
export function videosParaMostrar(videos: readonly VideoCriador[] | undefined, lang: 'pt' | 'en'): VideoCriador[] {
  const validos = (videos || []).filter((v) => playerDoVideo(v.url))
  const peso = (v: VideoCriador) => (v.idioma === lang ? 0 : v.idioma ? 2 : 1)
  return validos.map((v, i) => ({ v, i })).sort((a, b) => peso(a.v) - peso(b.v) || a.i - b.i).map((x) => x.v)
}

/** Vídeos de um pack: os dele ou, sem nenhum, o primeiro de cada item (sem repetir). */
export function videosDoPack(pack: { videos?: VideoCriador[] }, itens: readonly { videos?: VideoCriador[] }[], lang: 'pt' | 'en', max = 4): VideoCriador[] {
  if (pack.videos?.length) return videosParaMostrar(pack.videos, lang).slice(0, max)
  const out: VideoCriador[] = []
  for (const m of itens) {
    const v = videosParaMostrar(m.videos, lang)[0]
    if (v && !out.some((x) => x.url === v.url)) out.push(v)
  }
  return out.slice(0, max)
}
