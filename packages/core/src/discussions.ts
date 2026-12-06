// The GitHub Discussions categories of the product repository (docs/specs/site/community-hub.md R6, docs/COMMUNITY.md).
// GitHub has no API to rename a category, so the owner renames them by hand from the earlier Portuguese names to the
// English ones. The data build reads the categories when it has a token and matches each one by its known names, new
// and old; with nothing read, the site uses the new English slugs.

export type DiscussionKey = 'questions' | 'ideas' | 'showSetup' | 'news' | 'itemComments'

export interface DiscussionCategory {
  key: DiscussionKey
  /** The slug GitHub gives the English name: the default when the categories cannot be read. */
  slug: string
  /** The slug of the earlier Portuguese name. */
  oldSlug: string
  /** The English name first, then the earlier names. */
  names: readonly string[]
}

/** In the order the community page shows them. `itemComments` keeps the giscus comments of each item. */
export const DISCUSSION_CATEGORIES: readonly DiscussionCategory[] = [
  { key: 'questions', slug: 'q-a', oldSlug: 'duvidas', names: ['Q&A', 'Duvidas', 'Dúvidas'] },
  { key: 'ideas', slug: 'ideas', oldSlug: 'ideias', names: ['Ideas', 'Ideias'] },
  { key: 'showSetup', slug: 'show-and-tell', oldSlug: 'mostre-seu-setup', names: ['Show and tell', 'Mostre seu setup'] },
  { key: 'news', slug: 'announcements', oldSlug: 'novidades', names: ['Announcements', 'Novidades'] },
  { key: 'itemComments', slug: 'packs', oldSlug: 'pacotes', names: ['Packs', 'Pacotes'] },
]

export type DiscussionSlugs = Record<DiscussionKey, string>

/** A category slug as GitHub writes it: lower case letters, digits and hyphens. */
export const DISCUSSION_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/

/** The new English slugs, used when the categories were not read. */
export const defaultDiscussionSlugs = (): DiscussionSlugs =>
  Object.fromEntries(DISCUSSION_CATEGORIES.map((c) => [c.key, c.slug])) as DiscussionSlugs

const fold = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

interface ApiCategory {
  id?: unknown
  name?: unknown
  slug?: unknown
}

const list = (raw: unknown): ApiCategory[] => (Array.isArray(raw) ? raw.filter((x): x is ApiCategory => !!x && typeof x === 'object') : [])

/**
 * Each category's slug from the API list (`discussionCategories.nodes`: id, name and slug), found by its names, new or
 * old (case and accents ignored), then by its new or old slug. A category not found, or with an invalid slug, keeps the
 * new English slug.
 */
export function matchDiscussionSlugs(raw: unknown): DiscussionSlugs {
  const nodes = list(raw).filter((n) => typeof n.slug === 'string' && DISCUSSION_SLUG.test(n.slug))
  const out = defaultDiscussionSlugs()
  for (const c of DISCUSSION_CATEGORIES) {
    const names = c.names.map(fold)
    const found = nodes.find((n) => names.includes(fold(n.name))) ?? nodes.find((n) => n.slug === c.slug || n.slug === c.oldSlug)
    if (found) out[c.key] = found.slug as string
  }
  return out
}

/** The slugs the site uses: each one checked again; missing or invalid gives the new English slug. */
export function readDiscussionSlugs(raw: unknown): DiscussionSlugs {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const out = defaultDiscussionSlugs()
  for (const c of DISCUSSION_CATEGORIES) {
    const v = r[c.key]
    if (typeof v === 'string' && DISCUSSION_SLUG.test(v)) out[c.key] = v
  }
  return out
}

/** The current name of the category with that id (giscus finds an item's conversation by the category name), or null. */
export function categoryNameById(raw: unknown, id: unknown): string | null {
  if (typeof id !== 'string' || !id) return null
  const found = list(raw).find((n) => n.id === id)
  const name = typeof found?.name === 'string' ? found.name.trim() : ''
  return name && name.length <= 100 ? name : null
}
