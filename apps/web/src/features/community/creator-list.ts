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
      const name = typeof v.creator === 'string' ? v.creator.trim() : ''
      const channel = typeof v.channel === 'string' ? v.channel.trim().replace(/\/+$/, '') : ''
      if (!name || !CHANNEL.test(channel) || !videoPlayer(v.url)) continue
      const key = channel.toLowerCase()
      let c = byChannel.get(key)
      if (!c) {
        c = { name, channel, items: [], videos: 0 }
        if (v.language === 'pt' || v.language === 'en') c.lang = v.language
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

/**
 * The address name of a creator's page (site/creator-page.md R1): the channel's last path part, without "@", decoded,
 * without accents, in lowercase, with any run of other characters as one "-". "@vcp2.0" gives "vcp2-0".
 */
export function creatorSlug(channel: string): string {
  const last = channel.replace(/\/+$/, '').split('/').pop() ?? ''
  let name = last
  try {
    name = decodeURIComponent(last)
  } catch {
    // A broken escape keeps the raw text.
  }
  return name
    .replace(/^@/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export interface CreatorPage {
  slug: string
  creator: Creator
}

/**
 * One page per creator, in the list's order (R1). The same name on another platform gets "-instagram" or "-youtube";
 * a creator whose name is empty or still taken has no page.
 */
export function creatorPages(list: readonly Creator[]): CreatorPage[] {
  const taken = new Set<string>()
  const out: CreatorPage[] = []
  for (const creator of list) {
    const base = creatorSlug(creator.channel)
    if (!base) continue
    const slug = taken.has(base) ? `${base}-${creatorPlatform(creator.channel).toLowerCase()}` : base
    if (taken.has(slug)) continue
    taken.add(slug)
    out.push({ slug, creator })
  }
  return out
}

export interface CreatorVideoLink {
  /** The item the video is about. */
  item: string
  title: string
  url: string
}

/** A creator's videos, in catalog order, with the same checks as creatorsOf (R2). */
export function creatorVideos(items: readonly { id: string; videos?: readonly CreatorVideo[] }[], channel: string): CreatorVideoLink[] {
  const key = channel.replace(/\/+$/, '').toLowerCase()
  const out: CreatorVideoLink[] = []
  for (const item of items) {
    for (const v of item.videos ?? []) {
      const own = typeof v.channel === 'string' ? v.channel.trim().replace(/\/+$/, '').toLowerCase() : ''
      const name = typeof v.creator === 'string' ? v.creator.trim() : ''
      if (own !== key || !name || !videoPlayer(v.url)) continue
      out.push({ item: item.id, title: (typeof v.title === 'string' && v.title.trim()) || v.url, url: v.url })
    }
  }
  return out
}