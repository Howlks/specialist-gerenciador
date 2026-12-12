// The creators of the catalog videos and their pages (site/community-hub.md R15, site/creator-page.md), read once from
// the catalog at build time.
import { ITEMS, PACKS, type Pack } from '@/lib/catalog'
import { creatorPages, creatorsOf, creatorVideos, type CreatorPage, type CreatorVideoLink } from './creator-list'

export const CREATORS = creatorsOf(ITEMS)

export const CREATOR_PAGES: readonly CreatorPage[] = creatorPages(CREATORS)

const BY_SLUG = new Map(CREATOR_PAGES.map((p) => [p.slug, p]))
const BY_CHANNEL = new Map(CREATOR_PAGES.map((p) => [p.creator.channel, p.slug]))

export const creatorBySlug = (slug: string): CreatorPage | undefined => BY_SLUG.get(slug)

/** The page name of a creator, by channel; undefined when the creator has no page. */
export const slugOfChannel = (channel: string): string | undefined => BY_CHANNEL.get(channel)

/** The creator's videos (R2). */
export const videosOf = (page: CreatorPage): CreatorVideoLink[] => creatorVideos(ITEMS, page.creator.channel)

/** The official packs with at least one of the creator's items, in catalog order (R3). */
export const packsOf = (page: CreatorPage): Pack[] => PACKS.filter((p) => p.mods.some((id) => page.creator.items.includes(id)))
