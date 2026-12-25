// Social links: a public video or post about a catalog item, suggested through a GitHub issue (label "social") and approved
// by curation (label "approved"). scripts/social.mjs writes data/social.json and the site reads it back here, with one
// check (docs/specs/operations/social-links.md). Same moderation as the tips (community-tips.ts).
// No node:* here: the site uses it. Nothing is embedded or fetched: a link is only an address, a title and an author.
import { ID_RE as ID } from './catalog.ts'
import { REPO } from './community-tips.ts'

export type SocialNetwork = 'youtube' | 'x' | 'instagram' | 'tiktok' | 'linkedin' | 'reddit' | 'threads' | 'bluesky' | 'devto' | 'medium'

/** The name shown next to the link; the networks' own names, the same in both languages. */
export const NETWORK_NAMES: Record<SocialNetwork, string> = {
  youtube: 'YouTube',
  x: 'X',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  reddit: 'Reddit',
  threads: 'Threads',
  bluesky: 'Bluesky',
  devto: 'DEV',
  medium: 'Medium',
}

export interface SocialLink {
  /** The number of the issue that suggested it. */
  number: number
  /** The catalog item id. */
  item: string
  /** The address in its short form, without tracking or referral parameters (`socialUrl`). */
  url: string
  title: string
  /** Who made the video or the post, as text. */
  author: string
  /** The first day of the current run of failed checks (YYYY-MM-DD); empty when the last check found the page. */
  failingSince: string
  /** The page was missing on two different days: the link is not shown. */
  dead: boolean
}

export const SOCIAL_TITLE_MIN = 5
export const SOCIAL_TITLE_MAX = 120
export const SOCIAL_AUTHOR_MAX = 60
/** At most this many links per item: the newest (highest issue number). */
export const LINKS_PER_ITEM = 8

const DAY = /^\d{4}-\d{2}-\d{2}$/
const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** The post or video path of each network, and the address it is stored as. Profiles, searches and home pages do not match. */
const SHAPES: { network: SocialNetwork; hosts: readonly string[]; path: RegExp; to: (m: RegExpExecArray) => string }[] = [
  { network: 'youtube', hosts: ['youtu.be'], path: /^\/([\w-]{11})\/?$/, to: (m) => `https://www.youtube.com/watch?v=${m[1]}` },
  { network: 'youtube', hosts: ['youtube.com', 'm.youtube.com'], path: /^\/(?:shorts|live)\/([\w-]{11})\/?$/, to: (m) => `https://www.youtube.com/watch?v=${m[1]}` },
  { network: 'x', hosts: ['x.com', 'twitter.com', 'mobile.twitter.com'], path: /^\/(\w{1,15})\/status\/(\d{5,25})(?:\/.*)?$/, to: (m) => `https://x.com/${m[1]}/status/${m[2]}` },
  { network: 'instagram', hosts: ['instagram.com'], path: /^\/(?:[\w.]{1,30}\/)?(p|reel)\/([\w-]{5,40})\/?$/, to: (m) => `https://www.instagram.com/${m[1]}/${m[2]}/` },
  { network: 'tiktok', hosts: ['tiktok.com', 'm.tiktok.com'], path: /^\/@([\w.]{1,30})\/video\/(\d{5,25})\/?$/, to: (m) => `https://www.tiktok.com/@${m[1]}/video/${m[2]}` },
  { network: 'linkedin', hosts: ['linkedin.com'], path: /^\/(posts|pulse)\/([\w%.-]{3,250})\/?$/, to: (m) => `https://www.linkedin.com/${m[1]}/${m[2]}` },
  { network: 'linkedin', hosts: ['linkedin.com'], path: /^\/feed\/update\/(urn:li:(?:activity|share|ugcPost):\d{5,25})\/?$/, to: (m) => `https://www.linkedin.com/feed/update/${m[1]}` },
  { network: 'reddit', hosts: ['reddit.com', 'old.reddit.com'], path: /^\/r\/(\w{2,30})\/comments\/([a-z0-9]{4,12})(?:\/.*)?$/, to: (m) => `https://www.reddit.com/r/${m[1]}/comments/${m[2]}/` },
  { network: 'threads', hosts: ['threads.com', 'threads.net'], path: /^\/@([\w.]{1,30})\/post\/([\w-]{5,40})\/?$/, to: (m) => `https://www.threads.com/@${m[1]}/post/${m[2]}` },
  { network: 'bluesky', hosts: ['bsky.app'], path: /^\/profile\/([\w.:-]{3,80})\/post\/([a-z0-9]{5,20})\/?$/, to: (m) => `https://bsky.app/profile/${m[1]}/post/${m[2]}` },
  { network: 'devto', hosts: ['dev.to'], path: /^\/([\w-]{2,40})\/([\w-]{5,150})\/?$/, to: (m) => `https://dev.to/${m[1]}/${m[2]}` },
  { network: 'medium', hosts: ['medium.com'], path: /^\/(@?[\w.-]{2,60})\/([\w-]{8,200})\/?$/, to: (m) => `https://medium.com/${m[1]}/${m[2]}` },
]

/**
 * The network and the short address of a post or video, or null for anything else. The query and the fragment are always
 * dropped, so no tracking or referral code is published; the site never links outside this list of networks.
 */
export function socialUrl(raw: unknown): { network: SocialNetwork; url: string } | null {
  let u: URL
  try {
    u = new URL(String(raw ?? '').trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  if ((host === 'youtube.com' || host === 'm.youtube.com') && u.pathname === '/watch') {
    const v = u.searchParams.get('v') ?? ''
    return /^[\w-]{11}$/.test(v) ? { network: 'youtube', url: `https://www.youtube.com/watch?v=${v}` } : null
  }
  for (const s of SHAPES) {
    const m = s.hosts.includes(host) ? s.path.exec(u.pathname) : null
    if (m) return { network: s.network, url: s.to(m) }
  }
  return null
}

/** One line of plain text between `min` and `max` characters, or empty: no control character, no link, never truncated. */
export function cleanLine(raw: unknown, min: number, max: number): string {
  if (typeof raw !== 'string') return ''
  const text = raw.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim()
  const length = [...text].length
  return text === '_No response_' || length < min || length > max || text.includes('://') ? '' : text
}

/** The links that are well formed, newest first, at most 8 per item, each address once per item. The rest is dropped. */
export function checkSocial(list: unknown, itemExists: (id: string) => boolean = () => true): SocialLink[] {
  const links = (Array.isArray(list) ? list : []).flatMap((x): SocialLink[] => {
    if (!isRecord(x) || typeof x.item !== 'string' || !ID.test(x.item) || !itemExists(x.item)) return []
    const url = socialUrl(x.url)?.url
    const title = cleanLine(x.title, SOCIAL_TITLE_MIN, SOCIAL_TITLE_MAX)
    const author = cleanLine(x.author, 2, SOCIAL_AUTHOR_MAX)
    if (!url || url !== x.url || !title || !author) return []
    if (typeof x.number !== 'number' || !Number.isInteger(x.number) || x.number < 1) return []
    const failingSince = typeof x.failingSince === 'string' && DAY.test(x.failingSince) ? x.failingSince : ''
    return [{ number: x.number, item: x.item, url, title, author, failingSince, dead: failingSince !== '' && x.dead === true }]
  })
  links.sort((a, b) => b.number - a.number)
  const count = new Map<string, number>()
  const seen = new Set<string>()
  return links.filter((l) => {
    const n = count.get(l.item) ?? 0
    const key = `${l.item} ${l.url}`
    if (n >= LINKS_PER_ITEM || seen.has(key)) return false
    count.set(l.item, n + 1)
    seen.add(key)
    return true
  })
}

/** data/social.json as the site shows it: never throws, and a dead link is left out. */
export function readSocial(raw: unknown, itemExists: (id: string) => boolean = () => true): SocialLink[] {
  if (!isRecord(raw) || raw.version !== 1) return []
  return checkSocial(raw.links, itemExists).filter((l) => !l.dead)
}

const form = (repository: string, fields: Record<string, string>) =>
  REPO.test(String(repository)) ? `https://github.com/${repository}/issues/new?${new URLSearchParams(fields)}` : ''

/** The "Suggest a link" form with the item filled in; empty when the repository or the id is not valid. */
export const suggestLinkUrl = (repository: string, id: string): string =>
  ID.test(String(id)) ? form(repository, { template: 'social-link.yml', title: 'Link: ', about: `item:${id}` }) : ''

/** The "Request removal" form with the address filled in. Whoever made the post can ask, without having suggested it. */
export const removeLinkUrl = (repository: string, url: string): string =>
  socialUrl(url) ? form(repository, { template: 'link-removal.yml', title: 'Removal · Remoção: ', link: url }) : ''
