// Community packs approved by curation (data/comunidade.json, written by scripts/community.mjs): the one check the site
// showcase, the public /community.json feed and the window apply (operations/community-showcase.md R21, R22).

export interface CommunityPack {
  numero: number
  titulo: string
  autor: { login: string; avatar: string }
  url: string
  criadoEm: string
  itens: string[]
}

/** The public feed published as /community.json. */
export interface CommunityFeed {
  versao: 1
  /** When the data build wrote the file (ISO 8601). */
  generatedAt: string
  packs: CommunityPack[]
}

const isText = (x: unknown): x is string => typeof x === 'string'
const GITHUB = /^https:\/\/github\.com\//
const AVATAR = /^https:\/\/avatars\.githubusercontent\.com\//

/**
 * The packs that can be shown: a title, a github.com address and at least one item still in the catalog. Ids that are
 * not in the catalog are dropped, the title is cut at 80 characters and an avatar outside avatars.githubusercontent.com
 * becomes empty.
 */
export function readCommunityPacks(raw: unknown, itemExists: (id: string) => boolean): CommunityPack[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { packs?: unknown }).packs) ? (raw as { packs: unknown[] }).packs : []
  return list.flatMap((x) => {
    if (!x || typeof x !== 'object') return []
    const p = x as Partial<CommunityPack>
    const itens = Array.isArray(p.itens) ? p.itens.filter((id): id is string => isText(id) && itemExists(id)) : []
    if (!isText(p.titulo) || !isText(p.url) || !GITHUB.test(p.url) || !itens.length) return []
    const login = isText(p.autor?.login) ? p.autor.login : ''
    const avatar = isText(p.autor?.avatar) && AVATAR.test(p.autor.avatar) ? p.autor.avatar : ''
    return [{ numero: Number(p.numero) || 0, titulo: p.titulo.slice(0, 80), autor: { login, avatar }, url: p.url, criadoEm: isText(p.criadoEm) ? p.criadoEm : '', itens }]
  })
}

/** The public feed: the packs that can be shown, in the order of the file (highest issue number first), and when it was made. */
export function buildCommunityFeed(raw: unknown, itemExists: (id: string) => boolean, now: Date = new Date()): CommunityFeed {
  return { versao: 1, generatedAt: now.toISOString(), packs: readCommunityPacks(raw, itemExists) }
}
