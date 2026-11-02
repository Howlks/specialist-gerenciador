// Aceita o id do vídeo (11 caracteres) ou um link do YouTube e devolve só o id. Qualquer outra coisa vira "".
export function idDoYouTube(v: unknown): string {
  const s = String(v ?? '').trim()
  if (/^[\w-]{11}$/.test(s)) return s
  const m = s.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/)
  return m ? m[1] : ''
}

/** O tutorial do item ou, sem vídeo, uma busca no YouTube. */
export function linkTutorial(video: string | undefined, nome: string): { url: string; temVideo: boolean } {
  const id = idDoYouTube(video)
  if (id) return { url: `https://www.youtube.com/watch?v=${id}`, temVideo: true }
  return { url: `https://www.youtube.com/results?search_query=${encodeURIComponent(nome + ' tutorial')}`, temVideo: false }
}
