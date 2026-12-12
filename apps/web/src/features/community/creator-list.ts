// The creators whose videos the catalog links (site/community-hub.md R15): one entry per channel, built from the items'
// own videos at build time. Nothing is fetched: the name, the channel and the language come from the catalog.
import { videoPlayer, type CreatorVideo } from '@specialist-agent/core/media'

export interface Creator {
  name: string
  /** The channel or profile address, without a trailing slash. */
  channel: string
  lang?: 'pt' | 'en'
  /** Ids of the items their videos are about, in catalog order. */
  items: string[]
  videos: number
}

/** How many creators show before "Ver todos" (R15). */
export const CREATORS_SHOWN = 12

/** A channel on the two platforms the site plays (site/item-drawer.md, core media.ts): no query, fragment or space. */
const CHANNEL = /^https:\/\/www\.(youtube|instagram)\.com\/[^\s?#]+$/

/** The creators, grouped by channel (case ignored), most items first, then most videos, then by name. */
export function creatorsOf(items: readonly { id: string; videos?: readonly CreatorVideo[] }[]): Creator[] {
  const byChannel = new Map<string, Creator>()
  for (const item of items) {
    for (const v of item.videos ?? []) {
      const name = typeof v.criador === 'string' ? v.criador.trim() : ''
      const channel = typeof v.canal === 'string' ? v.canal.trim().replace(/\/+$/, '') : ''
      if (!name || !CHANNEL.test(channel) || !videoPlayer(v.url)) continue
      const key = channel.toLowerCase()
      let c = byChannel.get(key)
      if (!c) {
        c = { name, channel, items: [], videos: 0 }
        if (v.idioma === 'pt' || v.idioma === 'en') c.lang = v.idioma
        byChannel.set(key, c)
      }
      c.videos++
      if (!c.items.includes(item.id)) c.items.push(item.id)
    }
  }
  return [...byChannel.values()].sort((a, b) => b.items.length - a.items.length || b.videos - a.videos || a.name.localeCompare(b.name, 'pt'))
}

/** The page language's creators first, keeping the order inside each group (R15). */
export function creatorsFor(list: readonly Creator[], lang: 'pt' | 'en'): Creator[] {
  return [...list.filter((c) => c.lang === lang), ...list.filter((c) => c.lang !== lang)]
}

/** youtube or instagram, from the channel address. */
export function creatorPlatform(channel: string): 'YouTube' | 'Instagram' {
  return channel.startsWith('https://www.instagram.com/') ? 'Instagram' : 'YouTube'
}
