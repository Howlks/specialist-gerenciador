// Community packs inside the agent (community.md): the cached file or the empty one on start, and the site's
// /community.json with the feed's freshness rule (only a newer generatedAt replaces the cache).
import { readLimited } from '@specialist-agent/core/catalog'
import { readCommunityFeed } from '@specialist-agent/core/community'
import type { CommunityFeed } from '../shared/types.ts'
import { type FetchLike, httpsOrigin, siteFile, validDate } from './catalog.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

/** The bundled community file: empty, so a first start without the site shows no section (R3). */
export const EMPTY_COMMUNITY: CommunityFeed = { version: 1, generatedAt: '', packs: [] }

/** Larger than any real list of packs: a bigger body is refused before parsing (R1). */
export const MAX_COMMUNITY_BYTES = 1024 * 1024

// The agent keeps every pack that passes the core check; the window drops the ids its catalog does not have (R5), so a
// pack whose items arrive with a later catalog is not lost.
const anyItem = () => true

/** On start: the cache when it passes the core check and its date is readable and not in the future; otherwise the empty one. */
export function loadCommunity(ctx: Pick<Ctx, 'communityCache'>): CommunityFeed {
  const cached = readCommunityFeed(readJson<unknown>(ctx.communityCache, null), anyItem)
  return cached && validDate(cached.generatedAt) ? cached : EMPTY_COMMUNITY
}

/** Downloads `<site>/community.json`. Keeps it only if newer than the current one; any failure keeps what the agent has (R4). */
export async function refreshCommunity(ctx: Pick<Ctx, 'communityCache'>, site: string | undefined, fetchImpl: FetchLike, current?: CommunityFeed | null): Promise<CommunityFeed | null> {
  if (!site || !httpsOrigin(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'community.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    // The core's capped read: it counts bytes while reading and stops past the limit, with or without a content-length.
    const text = await readLimited(res, MAX_COMMUNITY_BYTES)
    const feed = readCommunityFeed(JSON.parse(text), anyItem)
    if (!feed || !validDate(feed.generatedAt)) return null
    if (current?.generatedAt && validDate(current.generatedAt) && !(Date.parse(feed.generatedAt) > Date.parse(current.generatedAt))) return null
    writeJson(ctx.communityCache, feed)
    return feed
  } catch {
    return null
  }
}
