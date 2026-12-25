// Catalog filters, search and sort: the same rule on the site (Explore and Packs) and in the manager (Discover).
// Each attribute comes from the catalog data. What cannot be known stays "?" (not stated), never made up.
import type { Catalog, CatalogItem, OS, Pack } from './types.ts'
import { worksInAis } from './ai-recipe.ts'
import { OTHER_AIS, aisNamedIn } from './ais.ts'
import { evaluationOf } from './evaluation.ts'
import { searchSynonyms, type WordSynonyms } from './find-pack.ts'
import { clonesRepo, lineStates, PIN_COMMITS, pinnedCommit } from './pinning.ts'
import { readState } from './security-reading.ts'
import { noAccents } from './text.ts'

/** Value of an attribute that the catalog does not provide. */
export const UNKNOWN = '?'

/** Which AI it works with. */
export const TARGETS: readonly string[] = ['claude-code', 'claude-app', ...OTHER_AIS, 'chatgpt', 'other']
/** What it is for. */
export const USES = ['code', 'web', 'video', 'image', 'audio', 'data', 'games', 'local', 'security', 'automation'] as const
/** GPU that accelerates the item; "cpu" runs without a GPU (slower), "none" does not need a GPU. */
export const GPUS = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'none'] as const
export const SYSTEMS = ['win', 'mac', 'linux'] as const
export const SECURITY_LEVELS = ['ok', 'warning', 'risk'] as const
/** The label next to the seal (security-phase-2 R13), in the order the first that fits applies. */
export const SECURITY_LABELS = ['blocked', 'risk', 'not-analyzed', 'pinned', 'analyzed'] as const
export type SecurityLabel = (typeof SECURITY_LABELS)[number]

type Analysis = { level?: string; reviewed?: { level?: string; blocked?: unknown } }

/**
 * The analysis ran, but read none of the item's code, as `readState` (security-reading.ts) answers. The one rule behind the label, the seal on a card and the pages. False without `security`: there is no seal then.
 */
export function codeNotRead(m: { security?: unknown } | null | undefined): boolean {
  return !!m?.security && !readState(m.security).codeRead
}

/**
 * What a seal says, in order (site/security-and-seals.md R3): the level, and `not-analyzed` when the code was not read. A
 * good level never shows for code nobody read; `warning` and `risk` stay, since a finding or curation gave them.
 */
export function sealMarks<L extends string>(m: { security?: unknown } | null | undefined, level: L | '' | null | undefined): (L | 'not-analyzed')[] {
  if (!level) return []
  if (!codeNotRead(m)) return [level]
  return level === 'ok' ? ['not-analyzed'] : [level, 'not-analyzed']
}

/** Not for a cloned repository, whose files come at the newest commit whatever the commands say, nor for a program that updates itself or downloads more later. Some command brings a fixed version, and none brings the newest one. */
const pinnedCommands = (m: Pick<CatalogItem, 'i' | 'selfUpdate' | 'unpinnedNote'>) => {
  const states = lineStates(m.i).map((x) => x.state)
  return !clonesRepo(m.i) && !m.selfUpdate && !m.unpinnedNote && states.includes('pinned') && !states.includes('unpinned')
}

/**
 * The label next to the seal (security-phase-2 R13), without changing `security.level` or the seal filter: `blocked` (curation's
 * review), `risk` (the effective level), `not-analyzed` (`codeNotRead`), `pinned` (the plan takes
 * `security.commit`, or every command runs a package with an exact version) or `analyzed`. Without `security`, null. With
 * `commitPinned: false`, `security.commit` does not count: for an install that takes HEAD.
 */
export function securityLabel(
  m: (Pick<CatalogItem, 'i' | 'repo' | 'selfUpdate' | 'unpinnedNote'> & { security?: unknown }) | null | undefined,
  { commitPinned = PIN_COMMITS }: { commitPinned?: boolean } = {},
): SecurityLabel | null {
  const security = m?.security as Analysis | null | undefined
  if (!m || !security) return null
  if (isBlockedItem(m)) return 'blocked'
  if ((security.reviewed?.level || security.level) === 'risk') return 'risk'
  if (codeNotRead(m)) return 'not-analyzed'
  if ((commitPinned && pinnedCommit(m)) || pinnedCommands(m)) return 'pinned'
  return 'analyzed'
}

type Reviewed = { security?: { reviewed?: { blocked?: unknown; note?: unknown; noteEn?: unknown } | null } | null }

/**
 * Curation blocked the item (`security.reviewed.blocked: true`, security-phase-2 R13): it stays in the catalog, its plan has no
 * steps and nothing installs it. The one rule the plan, the site, the manager and the connector use.
 */
export const isBlockedItem = (m: object | null | undefined): boolean => (m as Reviewed | null | undefined)?.security?.reviewed?.blocked === true

/** Curation's reason for a blocked item: `security.reviewed.note` (`noteEn` in English, when present). Empty when not blocked or without a note. */
export function blockedNote(m: object | null | undefined, lang: 'pt' | 'en' = 'pt'): string {
  if (!isBlockedItem(m)) return ''
  const r = (m as Reviewed).security!.reviewed!
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  return (lang === 'en' && text(r.noteEn)) || text(r.note)
}
export const MEDIA_TYPES = ['video', 'video-pt', 'video-en', 'preview'] as const
/** Needs internet or works without it. */
export const NETWORKS = ['online', 'offline'] as const
/** free: no account at all; claude: only the Claude account; account: another account; key: an API key; paid: a paid program. */
export const ACCESS_TYPES = ['free', 'claude', 'account', 'key', 'paid'] as const
/** Download size: up to 10 MB, up to 100 MB, up to 1 GB and over 1 GB. */
export const SIZES = ['upto10', 'upto100', 'upto1g', 'over1g'] as const
export const STATUSES = ['installed', 'not-installed', 'update'] as const
export const SORT_ORDERS = ['relevance', 'stars', 'trending', 'updated', 'size', 'name', 'contrib', 'newest', 'score'] as const
/** Updated in the last N days. */
export const DAY_STEPS = [0, 7, 30, 90, 180, 365] as const
export const STAR_STEPS = [0, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000] as const
export const CONTRIB_STEPS = [0, 5, 20, 50, 100, 300] as const

/** The least gain of a measured skill, in points (eval-score.md R11). */
export const SCORE_STEPS = [0, 10, 25, 50] as const

export type SortOrder = (typeof SORT_ORDERS)[number]

/** Value groups (several values in the same group add up; different groups intersect). */
export const FACETS = ['kind', 'target', 'use', 'cat', 'env', 'os', 'gpu', 'license', 'security', 'media', 'language', 'size', 'network', 'access', 'status'] as const
export type Facet = (typeof FACETS)[number]

/** Fixed values of each group. The others (type, category, environment, license, language) come from the catalog. */
export const FIXED_VALUES: Partial<Record<Facet, readonly string[]>> = {
  target: TARGETS, use: USES, os: SYSTEMS, gpu: GPUS, security: SECURITY_LEVELS, media: MEDIA_TYPES, network: NETWORKS, access: ACCESS_TYPES, size: SIZES, status: STATUSES,
}

const CATEGORY_USES: Record<string, readonly string[]> = {
  code: ['code'], mods: ['code'], sites: ['web'], design: ['web'], video: ['video'], avatar: ['video'], youtube: ['video'], captions: ['video'],
  dub: ['video', 'audio'], img: ['image'], voice: ['audio'], music: ['audio'], starters: ['web'], games: ['games'], local: ['local'], docs: ['data'], auto: ['automation'],
}

const KIND_ORDER = ['plugin', 'mod', 'skill', 'agent', 'rule', 'mcp', 'app', 'cli', 'lib']

/** The attributes of an item or pack that the filters use. Lists: an item can have several values. */
export interface Attributes {
  kind: string[]
  target: string[]
  use: string[]
  cat: string[]
  env: string[]
  os: string[]
  gpu: string[]
  license: string[]
  security: string[]
  media: string[]
  language: string[]
  size: string[]
  network: string[]
  access: string[]
  stars: number
  contributors: number
  /** Stars gained in the last weekly stats run (the catalog's `trending`), or null if it cannot be known. */
  trending: number | null
  /** Gain of the measured skill, in points (`evaluation`), or null without a measurement; always null for a pack. */
  score: number | null
  /** Last push (ms), 0 if not provided. */
  push: number
  /** Repository creation (ms), 0 if not provided. */
  created: number
  /** Megabytes to download and install, or null if it cannot be known. */
  sizeMb: number | null
  funding: boolean
  /** A connector on an https address: it goes inside the chat itself (R25). Always false for a pack. */
  hosted: boolean
}

/** An item or pack ready to filter: attributes and the search words. */
export interface Entry {
  id: string
  /** Pack (attributes summed from the items) or item. */
  pack: boolean
  /** Name in Portuguese and in English (sort by name). */
  name: string
  nameEn: string
  attrs: Attributes
  /** Ids of the items (the item itself or the pack items): installed, fits on the PC. */
  items: string[]
  search: SearchFields
}

export interface SearchFields {
  name: string[]
  tags: string[]
  text: string[]
  /** For the synonyms (R21): the category ids of each item, one list for an item and one per item for a pack. */
  cats?: readonly (readonly string[])[]
  /** For the synonyms (R21): a pack's theme id ('' without one); an item has none. */
  theme?: string
  /** The AIs it works with (`TARGETS`): a search for the name of an AI finds them (R24). */
  targets?: readonly string[]
}

/** Catalog fields beyond the base type: the ones the filters read (all optional). */
type FilterableItem = CatalogItem & {
  uses?: unknown
  targets?: unknown
  access?: unknown
  offline?: unknown
  disk?: unknown
  videos?: { language?: string }[]
  preview?: unknown
  security?: { level?: string; reviewed?: { level?: string } }
  en?: Record<string, unknown>
  powers?: unknown
  models?: unknown
  official?: unknown
}

const toList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const uniq = (xs: string[]) => [...new Set(xs)]
const toTime = (iso: unknown) => Date.parse(String(iso || '')) || 0

/** Uses Claude (browser, Code on the web or on the PC): needs the account and internet. */
const usesClaude = (m: CatalogItem) => m.env.some((e) => e === 'chat' || e === 'ccweb' || e === 'ccpc')
const commandsOf = (m: CatalogItem) => (m.i?.c || []).join(' && ')

/** What the install downloads is the repository itself (clone, plugin marketplace or skills installer). */
export function downloadsRepository(m: CatalogItem): boolean {
  if (m.i?.t === 'repo' || m.i?.t === 'skilldir' || m.i?.t === 'agentfile') return true
  return m.i?.t === 'cmd' && /claude plugin (marketplace add|install)|skills(@[\w.-]+)? add|git clone/.test(commandsOf(m))
}

export function sizeBand(mb: number | null): string {
  if (mb == null || !Number.isFinite(mb)) return UNKNOWN
  return mb <= 10 ? 'upto10' : mb <= 100 ? 'upto100' : mb <= 1024 ? 'upto1g' : 'over1g'
}

/** Packs of the "reverse" theme (reverse engineering and security) that have the item, when it is in no other one. */
function onlyInSecurityPacks(id: string, packs: readonly Pack[]): boolean {
  const containing = packs.filter((p) => p.mods.includes(id))
  return containing.length > 0 && containing.every((p) => p.theme === 'reverse')
}

function gpusOf(m: CatalogItem, byId: Record<string, CatalogItem>, seen = new Set<string>()): string[] {
  const r = m.req || {}
  if (r.from && byId[r.from] && !seen.has(r.from)) return gpusOf(byId[r.from]!, byId, seen.add(m.id))
  if (!m.env.includes('app') || (!r.v && !r.r)) return ['none']
  const vendors = r.gpu === 'nvidia' ? ['nvidia'] : r.gpu === 'nv+apple' ? ['nvidia', 'apple'] : r.gpu === 'any' ? ['nvidia', 'amd', 'intel', 'apple'] : []
  const out = r.cpu ? [...vendors, 'cpu'] : vendors
  return out.length ? out : [UNKNOWN]
}

/** Attributes of an item, only with what the catalog provides. */
export function itemAttributes(item: CatalogItem, cat: Pick<Catalog, 'packs'>, byId: Record<string, CatalogItem> = {}): Attributes {
  const m = item as FilterableItem
  const gh = m.gh || ({} as CatalogItem['gh'])
  const claude = usesClaude(m)
  const hasModels = !!m.models
  const runsLocally = m.env.includes('app') && (hasModels || m.cats.includes('local'))

  const hosted = m.kind === 'mcp' && /--transport (http|sse) \S+ https:\/\//.test(commandsOf(m))
  const target: string[] = []
  if (m.env.includes('ccpc') || m.env.includes('ccweb')) target.push('claude-code')
  if (m.env.includes('chat')) target.push('claude-app')
  // MCP connector is an open protocol: it works in any agent that accepts MCP. A remote server (https) also in ChatGPT.
  target.push(...worksInAis(m))
  if (hosted) target.push('chatgpt')
  if (m.env.includes('app')) target.push('other')
  target.push(...toList(m.targets).filter((a) => TARGETS.includes(a)))

  const uses = m.cats.flatMap((c) => CATEGORY_USES[c] || [])
  if (hasModels) uses.push('local')
  if (onlyInSecurityPacks(m.id, cat.packs)) uses.push('security')
  uses.push(...toList(m.uses).filter((u) => (USES as readonly string[]).includes(u)))

  const level = m.security?.reviewed?.level || m.security?.level
  const media: string[] = []
  const videos = Array.isArray(m.videos) ? m.videos : []
  if (videos.length) media.push('video')
  for (const v of videos) if (v.language === 'pt' || v.language === 'en') media.push(`video-${v.language}`)
  if (m.preview) media.push('preview')

  // Size: the free space the item asks for (with models), or the repository when it is the only thing downloaded.
  const disk = typeof m.disk === 'number' && m.disk > 0 ? m.disk * 1024 : null
  const repoKb = typeof gh.size === 'number' && gh.size >= 0 ? gh.size : null
  const sizeMb = disk ?? (!hasModels && repoKb != null && downloadsRepository(m) ? Math.max(0.01, repoKb / 1024) : null)

  const offline = m.offline === 1 || m.offline === true ? true : m.offline === 0 || m.offline === false ? false : null
  const network = offline === true ? 'offline' : offline === false || claude ? 'online' : runsLocally ? 'offline' : UNKNOWN

  const explicitAccess = typeof m.access === 'string' && (ACCESS_TYPES as readonly string[]).includes(m.access) ? m.access : null
  const access = explicitAccess ?? (claude ? 'claude' : runsLocally ? 'free' : UNKNOWN)

  return {
    kind: [m.kind],
    target: uniq(target),
    use: uniq(uses),
    cat: [...m.cats],
    env: [...m.env],
    os: SYSTEMS.filter((o) => !m.os || m.os[o as OS]),
    gpu: gpusOf(m, byId),
    license: [gh.license || UNKNOWN],
    security: [level || UNKNOWN],
    media,
    language: [typeof gh.language === 'string' && gh.language ? gh.language : UNKNOWN],
    size: [sizeBand(sizeMb)],
    network: [network],
    access: [access],
    stars: gh.stars || 0,
    contributors: gh.contributors || 0,
    trending: Number.isInteger(m.trending) ? (m.trending as number) : null,
    score: evaluationOf(m)?.gain ?? null,
    push: toTime(gh.push),
    created: toTime(gh.created),
    sizeMb,
    funding: !!gh.funding,
    hosted,
  }
}

const SECURITY_WORST_FIRST = ['risk', 'warning', UNKNOWN, 'ok']
const ACCESS_WORST_FIRST = ['paid', 'key', 'account', UNKNOWN, 'claude', 'free']

/**
 * Attributes of a pack from its items: what it has (types, uses, licenses...) adds up; where it runs (system,
 * GPU) is what all items accept; security and access take the worst item; stars add up.
 */
export function packAttributes(items: readonly Attributes[], pack?: { videos?: unknown; preview?: unknown }): Attributes {
  const union = (k: keyof Attributes) => uniq(items.flatMap((a) => a[k] as string[]))
  const inAll = (k: 'os') => SYSTEMS.filter((o) => items.every((a) => a[k].includes(o)))
  const ANY_GPU = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'none']
  const gpu = items.length ? ANY_GPU.filter((g) => items.every((a) => a.gpu.includes('none') || a.gpu.includes(g))) : []
  const worst = (k: 'security' | 'access', order: string[]) => {
    const vs = union(k)
    return [order.find((v) => vs.includes(v)) || UNKNOWN]
  }
  const networks = union('network')
  const media = union('media')
  if (Array.isArray(pack?.videos) && pack.videos.length && !media.includes('video')) media.push('video')
  if (pack?.preview && !media.includes('preview')) media.push('preview')
  const sizes = items.map((a) => a.sizeMb)
  const sizeMb = sizes.length && sizes.every((t) => t != null) ? sizes.reduce((n: number, t) => n + (t as number), 0) : null
  return {
    kind: union('kind'),
    target: union('target'),
    use: union('use'),
    cat: union('cat'),
    env: union('env'),
    os: inAll('os'),
    gpu: gpu.includes('none') ? gpu : gpu.length ? gpu : [UNKNOWN],
    license: union('license'),
    security: worst('security', SECURITY_WORST_FIRST),
    media,
    language: union('language'),
    size: [sizeBand(sizeMb)],
    network: [networks.includes('online') ? 'online' : networks.length && networks.every((r) => r === 'offline') ? 'offline' : UNKNOWN],
    access: worst('access', ACCESS_WORST_FIRST),
    stars: items.reduce((n, a) => n + a.stars, 0),
    contributors: items.reduce((n, a) => n + a.contributors, 0),
    trending: items.some((a) => a.trending != null) ? items.reduce((n, a) => n + (a.trending ?? 0), 0) : null,
    score: null,
    push: Math.max(0, ...items.map((a) => a.push)),
    created: Math.max(0, ...items.map((a) => a.created)),
    sizeMb,
    funding: items.some((a) => a.funding),
    hosted: false,
  }
}

// ---------- typo-tolerant search ----------

/** The words of the texts: without accents, in lowercase, once each. */
export const wordsOf = (...texts: unknown[]): string[] =>
  uniq(
    texts
      .flat(2)
      .map((t) => noAccents(t).toLowerCase())
      .join(' ')
      .split(/[^a-z0-9+#]+/)
      .filter(Boolean),
  )

/** Edit distance (with swap of two adjacent letters), stopping early above the limit. */
export function distance(a: string, b: string, limit = 2): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push(new Array<number>(b.length + 1).fill(0))
  for (let i = 0; i <= a.length; i++) d[i]![0] = i
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > limit) return limit + 1
  }
  return d[a.length]![b.length]!
}

/** How much a search word matches a word of the text (0 = no match). `known`: the search word itself is in the catalog. */
function matchScore(term: string, word: string, known: boolean): number {
  if (word === term) return 1
  if (word.startsWith(term)) return term.length >= 2 ? 0.9 : 0.5
  if (term.length >= 3 && word.includes(term)) return 0.7
  if (term.length < 4) return 0
  // A word the catalog has is not a typo of another one ("voice" is one letter from "voce"); its plural is still the word.
  if (known) return term.length - word.length === 1 && term.startsWith(word) ? 0.6 : 0
  const limit = term.length >= 8 ? 2 : 1
  // Typo in the whole word or in its beginning (someone still typing).
  if (distance(term, word, limit) <= limit) return 0.6
  if (word.length > term.length && distance(term, word.slice(0, term.length), limit) <= limit) return 0.5
  return 0
}

const WEIGHTS: ['name' | 'tags' | 'text', number][] = [['name', 3], ['tags', 2], ['text', 1]]

/** What an item gets for a word only through a synonym (R21): below the least real match, a typo at the start in the text (0.5). */
export const SYNONYM_SCORE = 0.4
/** A pack's items and theme are what it is about: a word that points to them weighs like a tag (R21). */
export const PACK_SYNONYM_SCORE = 2
/** An entry that works with the AI the search names (R24) weighs like a tag: one with the name in its own name comes first. */
const AI_SCORE = 2
/** Least synonym level that counts: a whole item, half of a pack's items, or a pack's theme alone. */
const SYNONYM_MIN = 0.25

/**
 * What a word gets through its synonyms (R21). Level: the share of the entry's items in a category the word points to
 * (an item: 0 or 1); for a pack, that share plus 1 when the word points to its theme, halved. Below `SYNONYM_MIN`, 0.
 */
function synonymScore(to: WordSynonyms | undefined, fields: SearchFields): number {
  if (!to) return 0
  const lists = fields.cats ?? []
  const share = lists.length ? lists.filter((cs) => cs.some((c) => to.cats.has(c))).length / lists.length : 0
  if (fields.theme === undefined) return share >= SYNONYM_MIN ? SYNONYM_SCORE * share : 0
  const level = (share + (to.themes.has(fields.theme) ? 1 : 0)) / 2
  return level >= SYNONYM_MIN ? PACK_SYNONYM_SCORE * level : 0
}

/**
 * Scorer for a search: compares each typed word only once with each known word (the vocabulary of
 * all entries) and then only looks up the table. So the search with typos stays fast on every key press.
 * The synonyms of each word (`searchSynonyms`) are also worked out once, here. `isKnown` says whether the catalog has the
 * word as typed: a known word takes no typo (R7).
 */
export function createScorer(q: string, isKnown: (term: string) => boolean = () => false): (fields: SearchFields) => number {
  const terms = wordsOf(q)
  if (!terms.length) return () => 1
  const known = terms.map(isKnown)
  const synonyms = searchSynonyms(q)
  const pointsTo = terms.map((t) => synonyms.get(t))
  // "vs code" names an AI: each of its words is answered by what works with it, not only by who writes them.
  const named = aisNamedIn(q)
  const aisOf = terms.map((t) => named.filter((a) => a.words.includes(t)).map((a) => a.id))
  const tables = terms.map(() => new Map<string, number>())
  const score = (i: number, p: string) => {
    const t = tables[i]!
    let v = t.get(p)
    if (v === undefined) t.set(p, (v = matchScore(terms[i]!, p, known[i]!)))
    return v
  }
  return (fields) => {
    let total = 0
    for (let i = 0; i < terms.length; i++) {
      let best = 0
      for (const [field, weight] of WEIGHTS) for (const p of fields[field]) {
        const v = score(i, p) * weight
        if (v > best) best = v
      }
      best = Math.max(best, synonymScore(pointsTo[i], fields))
      if (aisOf[i]!.some((id) => fields.targets?.includes(id))) best = Math.max(best, AI_SCORE)
      if (!best) return 0
      total += best
    }
    return total
  }
}

/** Whether some entry has the word exactly as typed. */
const knownIn = (entries: readonly Entry[]) => (term: string): boolean => entries.some((e) => WEIGHTS.some(([field]) => e.search[field].includes(term)))

/** Search points: each word needs to match in some field (name counts more). 0 = does not pass. */
export const scoreSearch = (fields: SearchFields, q: string): number => createScorer(q)(fields)

type Labels = Partial<Record<'categories' | 'kinds' | 'themes', Record<string, string>>>
const labelsOf = (cat: Catalog, en: Labels) => (group: keyof Labels, id: string) => [String((cat[group] as Record<string, string> | undefined)?.[id] || ''), String(en[group]?.[id] || '')]

/** Catalog items ready to filter. */
export function itemEntries(cat: Catalog): Entry[] {
  const byId = Object.fromEntries(cat.items.map((m) => [m.id, m]))
  const en = ((cat as { en?: Labels }).en || {}) as Labels
  const label = labelsOf(cat, en)
  return cat.items.map((item) => {
    const m = item as FilterableItem
    const attrs = itemAttributes(item, cat, byId)
    const e = (m.en || {}) as Record<string, unknown>
    return {
      id: m.id,
      pack: false,
      name: m.name,
      nameEn: typeof e.name === 'string' && e.name ? e.name : m.name,
      attrs,
      items: [m.id],
      search: {
        name: wordsOf(m.name, e.name, m.id, m.repo.split('/')),
        tags: wordsOf(m.cats.map((c) => label('categories', c)), label('kinds', m.kind), m.kind, attrs.use, attrs.language.filter((l) => l !== UNKNOWN)),
        text: wordsOf(m.sub, m.what, e.sub, e.what, toList(m.powers), toList(e.powers)),
        cats: [[...m.cats]],
        targets: attrs.target,
      },
    }
  })
}

/** Catalog packs ready to filter, with the attributes summed from the items. */
export function packEntries(cat: Catalog, items: readonly Entry[] = itemEntries(cat)): Entry[] {
  const byId = new Map(items.map((x) => [x.id, x]))
  const en = ((cat as { en?: Labels }).en || {}) as Labels
  const label = labelsOf(cat, en)
  return cat.packs.map((p) => {
    const members = p.mods.flatMap((id) => byId.get(id) ?? [])
    const e = ((p as { en?: Record<string, unknown> }).en || {}) as Record<string, unknown>
    const x = p as Pack & { goal?: string; pitch?: string; videos?: unknown; preview?: unknown }
    // A reference setup is also found by its author (name weight) and by curation's summary (text weight).
    const attrs = packAttributes(members.map((d) => d.attrs), x)
    const author = x.source && typeof x.source === 'object' && typeof x.source.author === 'string' ? x.source.author : undefined
    return {
      id: p.id,
      pack: true,
      name: p.name,
      nameEn: typeof e.name === 'string' && e.name ? e.name : p.name,
      attrs,
      items: members.map((d) => d.id),
      search: {
        name: wordsOf(p.name, e.name, p.id, author),
        tags: wordsOf(label('themes', String(p.theme || '')), members.map((d) => d.search.name), members.flatMap((d) => d.search.tags)),
        text: wordsOf(x.goal, x.pitch, e.goal, e.pitch, x.summary, e.summary),
        cats: members.flatMap((d) => d.search.cats ?? []),
        theme: String(p.theme || ''),
        targets: attrs.target,
      },
    }
  })
}

/**
 * The packs a search finds, best first (search points, then summed stars), at most `max` (R22). Without a search,
 * none: Explore shows them in a row above the items only while something is typed.
 */
export function bestPacks(packs: readonly Entry[], q: string, max = 3): Entry[] {
  if (!wordsOf(q).length) return []
  const score = createScorer(q, knownIn(packs))
  return packs
    .map((e) => ({ e, p: score(e.search) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || b.e.attrs.stars - a.e.attrs.stars)
    .slice(0, max)
    .map((x) => x.e)
}

// ---------- filter ----------

export interface Filter {
  q: string
  /** Per group, the chosen values (they add up within the group). */
  f: Partial<Record<Facet, string[]>>
  /** Stars: minimum and maximum (0 = no limit). */
  minStars: number
  maxStars: number
  contrib: number
  /** Only skills measured with at least this gain, in points (0 = any item, measured or not). */
  minScore: number
  /** Updated in the last N days (0 = any date). */
  days: number
  /** Only what runs on this PC (memory, GPU and disk). */
  fits: boolean
  /** Also shows the new projects (below the star threshold). */
  newProjects: boolean
  /** Only projects that accept support. */
  funding: boolean
  order: SortOrder
}

export const emptyFilter = (): Filter => ({ q: '', f: {}, minStars: 0, maxStars: 0, contrib: 0, minScore: 0, days: 0, fits: false, newProjects: false, funding: false, order: 'relevance' })

export interface FilterContext {
  now: number
  /** Projects with fewer stars stay hidden until `newProjects` is enabled. 0 = shows all. */
  starThreshold?: number
  /** The item does not run on this PC (memory, GPU or disk). Without PC info, nothing is left out. */
  doesNotFit?: (id: string) => boolean
  /** Status on the computer: installed, with an update, or null (not installed). */
  status?: (id: string) => 'installed' | 'update' | null
  /** Sort by name in the page language. */
  lang?: 'pt' | 'en'
}

type Rule = Facet | 'q' | 'stars' | 'contrib' | 'score' | 'days' | 'fits' | 'newProjects' | 'funding'

/** Status of an entry: installed (all items), update (some has an update) or not-installed. */
function statusOf(e: Entry, c: FilterContext): string[] {
  if (!c.status) return []
  const st = e.items.map((id) => c.status!(id))
  if (st.some((s) => s === 'update')) return ['update', 'installed']
  return st.length && st.every((s) => s) ? ['installed'] : ['not-installed']
}

const valuesOf = (e: Entry, k: Facet, c: FilterContext): string[] => (k === 'status' ? statusOf(e, c) : e.attrs[k])

/** Rules the entry does not meet (empty = passes). */
function failedRules(e: Entry, f: Filter, c: FilterContext, points: number): Rule[] {
  const out: Rule[] = []
  const a = e.attrs
  if (f.q.trim() && !points) out.push('q')
  for (const k of FACETS) {
    const wanted = f.f[k]
    if (wanted?.length && !valuesOf(e, k, c).some((v) => wanted.includes(v))) out.push(k)
  }
  if ((f.minStars && a.stars < f.minStars) || (f.maxStars && a.stars > f.maxStars)) out.push('stars')
  if (f.contrib && a.contributors < f.contrib) out.push('contrib')
  if (f.minScore && (a.score === null || a.score < f.minScore)) out.push('score')
  if (f.days && (!a.push || c.now - a.push > f.days * 864e5)) out.push('days')
  if (f.fits && c.doesNotFit && e.items.some((id) => c.doesNotFit!(id))) out.push('fits')
  if (!f.newProjects && c.starThreshold && !e.pack && a.stars < c.starThreshold) out.push('newProjects')
  if (f.funding && !a.funding) out.push('funding')
  return out
}

export interface Counts {
  /** Per group and value: how many show up when that value is checked, with all the other filters. */
  f: Record<Facet, Record<string, number>>
  fits: number
  funding: number
  /** Hidden new projects that would show up when showing the new ones. */
  newProjects: number
  days: Record<number, number>
  stars: Record<number, number>
}

export interface FilterResult {
  list: Entry[]
  counts: Counts
  /** Search points of each entry in the list (for the sort by relevance). */
  points: Map<string, number>
}

const comparator = (order: SortOrder, points: Map<string, number>, c: FilterContext, chosen: readonly string[] = []) => {
  const en = c.lang === 'en'
  const name = (e: Entry) => (en ? e.nameEn : e.name)
  const size = (e: Entry) => e.attrs.sizeMb ?? Infinity
  const byStars = (a: Entry, b: Entry) => b.attrs.stars - a.attrs.stars
  // Unknown weekly gain goes to the end, like an unknown size.
  const gain = (e: Entry) => e.attrs.trending ?? -Infinity
  const score = (e: Entry) => e.attrs.score ?? -Infinity
  // With ChatGPT chosen, what goes inside it comes before the programs that only work next to it (R25).
  const inside = (e: Entry) => (chosen.includes('chatgpt') && e.attrs.hosted ? 1 : 0)
  const table: Record<SortOrder, (a: Entry, b: Entry) => number> = {
    relevance: (a, b) => (points.get(b.id) ?? 0) - (points.get(a.id) ?? 0) || inside(b) - inside(a) || byStars(a, b),
    stars: byStars,
    trending: (a, b) => (gain(a) === gain(b) ? 0 : gain(b) > gain(a) ? 1 : -1) || byStars(a, b),
    updated: (a, b) => b.attrs.push - a.attrs.push || byStars(a, b),
    size: (a, b) => size(a) - size(b) || byStars(a, b),
    name: (a, b) => name(a).localeCompare(name(b), en ? 'en' : 'pt-BR'),
    contrib: (a, b) => b.attrs.contributors - a.attrs.contributors || byStars(a, b),
    newest: (a, b) => b.attrs.created - a.attrs.created || byStars(a, b),
    score: (a, b) => (score(a) === score(b) ? 0 : score(b) > score(a) ? 1 : -1) || byStars(a, b),
  }
  return table[order] || table.relevance
}

/** Filters, counts each value of each group and sorts. */
export function filterEntries(entries: readonly Entry[], f: Filter, c: FilterContext): FilterResult {
  const counts: Counts = {
    f: Object.fromEntries(FACETS.map((k) => [k, {}])) as Record<Facet, Record<string, number>>,
    fits: 0, funding: 0, newProjects: 0,
    days: Object.fromEntries(DAY_STEPS.map((d) => [d, 0])),
    stars: Object.fromEntries(STAR_STEPS.map((d) => [d, 0])),
  }
  const points = new Map<string, number>()
  const list: Entry[] = []
  const countValues = (k: Facet, e: Entry) => {
    for (const v of valuesOf(e, k, c)) counts.f[k][v] = (counts.f[k][v] || 0) + 1
  }
  const scorer = createScorer(f.q, knownIn(entries))
  for (const e of entries) {
    const p = scorer(e.search)
    const failed = failedRules(e, f, c, p)
    if (!failed.length) {
      list.push(e)
      points.set(e.id, p)
    }
    // Count for a value: the entries that only fail (if they fail) in that value's own group.
    const onlyFailure = failed.length === 1 ? failed[0] : failed.length ? null : undefined
    for (const k of FACETS) if (onlyFailure === undefined || onlyFailure === k) countValues(k, e)
    if (onlyFailure === undefined || onlyFailure === 'fits') if (!c.doesNotFit || !e.items.some((id) => c.doesNotFit!(id))) counts.fits++
    if ((onlyFailure === undefined || onlyFailure === 'funding') && e.attrs.funding) counts.funding++
    if (onlyFailure === 'newProjects') counts.newProjects++
    if (onlyFailure === undefined || onlyFailure === 'days') for (const d of DAY_STEPS) if (!d || (e.attrs.push && c.now - e.attrs.push <= d * 864e5)) counts.days[d]!++
    if (onlyFailure === undefined || onlyFailure === 'stars') for (const s of STAR_STEPS) if (e.attrs.stars >= s && (!f.maxStars || e.attrs.stars <= f.maxStars)) counts.stars[s]!++
  }
  list.sort(comparator(f.order, points, c, f.f.target))
  return { list, counts, points }
}

/** How many filters are on (the search and the sort do not count). */
export function activeFilterCount(f: Filter): number {
  const groups = FACETS.reduce((n, k) => n + (f.f[k]?.length || 0), 0)
  return groups + (f.minStars ? 1 : 0) + (f.maxStars ? 1 : 0) + (f.contrib ? 1 : 0) + (f.minScore ? 1 : 0) + (f.days ? 1 : 0) + (f.fits ? 1 : 0) + (f.newProjects ? 1 : 0) + (f.funding ? 1 : 0)
}

/** Some skill was measured: only then do the score filter and its order show (eval-score.md R11). */
export const hasScores = (entries: readonly Entry[]): boolean => entries.some((e) => e.attrs.score !== null)

/** The orders a screen offers: the score's only with a measured skill, or when a link already asks for it. */
export const sortOrders = (entries: readonly Entry[], current?: SortOrder): SortOrder[] =>
  SORT_ORDERS.filter((o) => o !== 'score' || current === 'score' || hasScores(entries))

/** Values of a group that exist in the catalog, in display order. */
export function facetValues(k: Facet, entries: readonly Entry[], cat?: { kinds?: object; categories?: object; environments?: object }): string[] {
  if (k === 'status') return [...STATUSES]
  const fixed = FIXED_VALUES[k]
  if (fixed) return !entries.some((e) => e.attrs[k].includes(UNKNOWN)) ? [...fixed] : [...fixed, UNKNOWN]
  if (k === 'kind') {
    const kinds = Object.keys(cat?.kinds || {})
    return cat ? [...KIND_ORDER.filter((t) => kinds.includes(t)), ...kinds.filter((t) => !KIND_ORDER.includes(t))] : [...KIND_ORDER]
  }
  if (k === 'cat') return Object.keys(cat?.categories || {})
  if (k === 'env') return Object.keys(cat?.environments || {})
  const tally = new Map<string, number>()
  for (const e of entries) for (const v of e.attrs[k]) tally.set(v, (tally.get(v) || 0) + 1)
  // License and language: the most common first, "não informado" at the end.
  return [...tally.entries()].sort((a, b) => (a[0] === UNKNOWN ? 1 : b[0] === UNKNOWN ? -1 : b[1] - a[1] || a[0].localeCompare(b[0]))).map(([v]) => v)
}

// ---------- address (URL) ----------

const URL_KEYS: Record<Facet, string> = {
  kind: 'kind', target: 'ai', use: 'use', cat: 'cat', env: 'env', os: 'os', gpu: 'gpu', license: 'license', security: 'security', media: 'media', language: 'language', size: 'size', network: 'network', access: 'access', status: 'status',
}
const URL_VALUE = /^[\w.+#?-]{1,40}$/

/** Filter for the URL: only what differs from the default, values separated by commas. */
export function toParams(f: Filter, base?: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams(base)
  for (const k of ['q', 'order', 'min-stars', 'max-stars', 'contrib', 'score', 'days', 'fits', 'new', 'funding', ...Object.values(URL_KEYS)]) p.delete(k)
  if (f.q.trim()) p.set('q', f.q.trim())
  for (const k of FACETS) if (f.f[k]?.length) p.set(URL_KEYS[k], f.f[k]!.join(','))
  if (f.minStars) p.set('min-stars', String(f.minStars))
  if (f.maxStars) p.set('max-stars', String(f.maxStars))
  if (f.contrib) p.set('contrib', String(f.contrib))
  if (f.minScore) p.set('score', String(f.minScore))
  if (f.days) p.set('days', String(f.days))
  if (f.fits) p.set('fits', '1')
  if (f.newProjects) p.set('new', '1')
  if (f.funding) p.set('funding', '1')
  if (f.order !== 'relevance') p.set('order', f.order)
  return p
}

/** Filter from a URL: unknown or malformed values are left out. */
export function fromParams(p: URLSearchParams): Filter {
  const f = emptyFilter()
  f.q = (p.get('q') || '').slice(0, 120)
  for (const k of FACETS) {
    const v = p.get(URL_KEYS[k])
    if (!v) continue
    const fixed = FIXED_VALUES[k]
    const vs = uniq(v.split(',').map((x) => x.trim()).filter((x) => URL_VALUE.test(x) && (!fixed || fixed.includes(x) || x === UNKNOWN)))
    if (vs.length) f.f[k] = vs.slice(0, 40)
  }
  const num = (k: string, max: number) => {
    const n = Math.round(Number(p.get(k)))
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0
  }
  f.minStars = num('min-stars', 10_000_000)
  f.maxStars = num('max-stars', 10_000_000)
  f.contrib = num('contrib', 100_000)
  f.minScore = num('score', 100)
  f.days = num('days', 3650)
  f.fits = p.get('fits') === '1'
  f.newProjects = p.get('new') === '1'
  f.funding = p.get('funding') === '1'
  const order = p.get('order') as SortOrder | null
  if (order && (SORT_ORDERS as readonly string[]).includes(order)) f.order = order
  return f
}

/** The URL has some filter (to know whether it rules or the saved filter applies). */
export const hasFilterInUrl = (p: URLSearchParams) => ['q', 'order', 'min-stars', 'max-stars', 'contrib', 'score', 'days', 'fits', 'new', 'funding', ...Object.values(URL_KEYS)].some((k) => p.has(k))

/** Turns a value in a group on or off. */
export function toggle(f: Filter, k: Facet, v: string): Filter {
  const current = f.f[k] || []
  const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v]
  const g = { ...f.f }
  if (next.length) g[k] = next
  else delete g[k]
  return { ...f, f: g }
}

/** Needs more free space than the disk has (only when both are known). */
export const notEnoughDisk = (attrs: Pick<Attributes, 'sizeMb'>, freeGb: number | null | undefined) =>
  freeGb != null && Number.isFinite(freeGb) && freeGb >= 0 && attrs.sizeMb != null && attrs.sizeMb / 1024 > freeGb
