// Community packs approved by curation (data/comunidade.json, written by scripts/community.mjs): the one check the site
// showcase, the public /community.json feed and the window apply (operations/community-showcase.md R21, R22).

/** A pack as data/comunidade.json stores it and the site showcase reads it (community-showcase R11). */
export interface CommunityPack {
  numero: number
  titulo: string
  autor: { login: string; avatar: string }
  url: string
  criadoEm: string
  itens: string[]
}

/** A pack in the public feed: a new contract, so its keys are in English (community-showcase R22). */
export interface CommunityFeedPack {
  number: number
  title: string
  author: { login: string; avatar: string }
  url: string
  /** YYYY-MM-DD, or empty when unknown. */
  createdAt: string
  /** Catalog item ids. */
  items: string[]
}

/** The public feed published as /community.json. */
export interface CommunityFeed {
  version: 1
  /** When the data build wrote the file (ISO 8601); changes on every build. */
  generatedAt: string
  packs: CommunityFeedPack[]
}

/** A GitHub login: letters, digits and hyphens, up to 39 characters, not starting with a hyphen. */
export const GITHUB_LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/

const isText = (x: unknown): x is string => typeof x === 'string'
const GITHUB = /^https:\/\/github\.com\//
const AVATAR = /^https:\/\/avatars\.githubusercontent\.com\//

/**
 * The packs that can be shown: a title that is not blank, a github.com address and at least one item still in the catalog. Ids that are
 * not in the catalog are dropped, the title is cut at 80 characters, and a login that is not a GitHub login or an
 * avatar outside avatars.githubusercontent.com becomes empty.
 */
export function readCommunityPacks(raw: unknown, itemExists: (id: string) => boolean): CommunityPack[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { packs?: unknown }).packs) ? (raw as { packs: unknown[] }).packs : []
  return list.flatMap((x) => {
    if (!x || typeof x !== 'object') return []
    const p = x as Partial<CommunityPack>
    const itens = Array.isArray(p.itens) ? p.itens.filter((id): id is string => isText(id) && itemExists(id)) : []
    if (!isText(p.titulo) || !p.titulo.trim() || !isText(p.url) || !GITHUB.test(p.url) || !itens.length) return []
    const login = isText(p.autor?.login) && GITHUB_LOGIN.test(p.autor.login) ? p.autor.login : ''
    const avatar = isText(p.autor?.avatar) && AVATAR.test(p.autor.avatar) ? p.autor.avatar : ''
    return [{ numero: Number(p.numero) || 0, titulo: p.titulo.slice(0, 80), autor: { login, avatar }, url: p.url, criadoEm: isText(p.criadoEm) ? p.criadoEm : '', itens }]
  })
}

/** One checked pack with the feed's English keys. */
export function toFeedPack(p: CommunityPack): CommunityFeedPack {
  return { number: p.numero, title: p.titulo, author: { login: p.autor.login, avatar: p.autor.avatar }, url: p.url, createdAt: p.criadoEm, items: p.itens }
}

/**
 * Reads a downloaded /community.json back (the window's side, manager/community.md R2, R5): the same check as
 * readCommunityPacks, applied to the feed's English keys. Null when it is not a version 1 feed with a `generatedAt` text.
 */
export function readCommunityFeed(raw: unknown, itemExists: (id: string) => boolean): CommunityFeed | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as { version?: unknown; generatedAt?: unknown; packs?: unknown }
  if (r.version !== 1 || !isText(r.generatedAt)) return null
  const list = Array.isArray(r.packs) ? r.packs : []
  const stored = list.map((x) => {
    if (!x || typeof x !== 'object') return null
    const p = x as Partial<CommunityFeedPack>
    return { numero: p.number, titulo: p.title, autor: p.author, url: p.url, criadoEm: p.createdAt, itens: p.items }
  })
  return { version: 1, generatedAt: r.generatedAt, packs: readCommunityPacks({ packs: stored }, itemExists).map(toFeedPack) }
}

/** The public feed: the packs that can be shown, in the order of the file (highest issue number first), and when it was made. */
export function buildCommunityFeed(raw: unknown, itemExists: (id: string) => boolean, now: Date = new Date()): CommunityFeed {
  return { version: 1, generatedAt: now.toISOString(), packs: readCommunityPacks(raw, itemExists).map(toFeedPack) }
}
