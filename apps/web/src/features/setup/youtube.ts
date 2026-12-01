// Accepts the video id (11 characters) or a YouTube link and returns only the id. Anything else becomes "".
export function idDoYouTube(v: unknown): string {
  const s = String(v ?? '').trim()
  if (/^[\w-]{11}$/.test(s)) return s
  const m = s.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/)
  return m ? m[1] : ''
}

/** The item tutorial or, with no video, a YouTube search. */
export function linkTutorial(video: string | undefined, nome: string): { url: string; temVideo: boolean } {
  const id = idDoYouTube(video)
  if (id) return { url: `https://www.youtube.com/watch?v=${id}`, temVideo: true }
  return { url: `https://www.youtube.com/results?search_query=${encodeURIComponent(nome + ' tutorial')}`, temVideo: false }
}
