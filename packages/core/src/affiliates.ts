// The products the site recommends and their affiliate programs (docs/specs/site/recommended.md): data/affiliates.json,
// edited by hand. The data build stops on any problem (R2). A program with an empty id never gives an affiliate link
// (R3), and the order is always by name, so a commission can never move a product (R5).

/** A text in the two languages of the screens. */
export interface Pair {
  pt: string
  en: string
}

/** The product shows only when the item does not run well on this computer, or always (R7). */
export type RecommendationWhen = 'always' | 'wont-run'

export interface Recommendation {
  id: string
  name: string
  need: string
  /** Where the button goes: the affiliate address with an id, otherwise the product's own page. */
  url: string
  /** True only with a filled in id of an open program: the notice and `rel="sponsored"` go with it (R4). */
  affiliate: boolean
  program: string
  what: Pair
  who: Pair
  why: Pair
  /** What to know before paying: a limit or a drawback. */
  watch: Pair
  items: string[]
  packs: string[]
  categories: string[]
  /** Smallest GPU memory (GB) an item asks for that makes this product relate to it; 0 for none. */
  vram: number
  when: RecommendationWhen
  /** Only for the Portuguese screens: a store that sells in Brazil. */
  ptOnly: boolean
  /** The address for one item, with its GPU memory in place of `{vram}`; '' for none. */
  itemUrl: string
}

export interface RecommendationNeed {
  id: string
  name: Pair
  intro: Pair
  /** Catalog items that solve the same need for free, shown before the products. */
  free: string[]
}

export interface Recommendations {
  needs: RecommendationNeed[]
  products: Recommendation[]
}

/** What the file may cite from the catalog. */
export interface CatalogIds {
  items: ReadonlySet<string>
  packs: ReadonlySet<string>
  categories: ReadonlySet<string>
}

type Raw = Record<string, unknown>

const PROGRAM_KEYS = ['id', 'name', 'site', 'signup', 'link', 'affiliateId', 'status', 'commission', 'countries', 'source', 'checkedAt', 'notes']
const NEED_KEYS = ['id', 'name', 'intro', 'free']
const PRODUCT_KEYS = ['id', 'name', 'need', 'program', 'url', 'itemUrl', 'what', 'who', 'why', 'watch', 'items', 'packs', 'categories', 'vram', 'when', 'withoutId', 'ptOnly']

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const CODE = /^[\w.~-]{2,80}$/
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const strings = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === 'string')
const pair = (v: unknown): Pair => ({ pt: text(obj(v).pt), en: text(obj(v).en) })

function isHttps(v: unknown): boolean {
  if (typeof v !== 'string' || !/^https:\/\/[^\s"'<>\\]+$/.test(v)) return false
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password
  } catch {
    return false
  }
}

function isDay(v: unknown): boolean {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** The three forms of `link`: the whole address is the id, a parameter added to the product's address, or a template. */
function linkForm(link: string): 'own' | 'param' | 'template' | '' {
  if (link === '{id}') return 'own'
  if (/^\?[\w-]+=\{id\}$/.test(link)) return 'param'
  if (link.split('{id}').length === 2 && isHttps(link.replace('{id}', 'x'))) return 'template'
  return ''
}

const goodId = (link: string, id: string): boolean => (linkForm(link) === 'own' ? isHttps(id) : CODE.test(id))

/** The affiliate address of `url`, or '' when the program is closed, has no id or has a wrong one (R3). */
export function affiliateUrl(program: unknown, url: string): string {
  const p = obj(program)
  const id = text(p.affiliateId)
  const link = text(p.link)
  if (!id || p.status !== 'open' || !goodId(link, id)) return ''
  const form = linkForm(link)
  if (form === 'own') return id
  if (form === 'template') return link.replace('{id}', encodeURIComponent(id))
  if (form !== 'param' || !isHttps(url)) return ''
  const u = new URL(url)
  u.searchParams.set(link.slice(1, link.indexOf('=')), id)
  return u.toString()
}

function unknownKeys(v: Raw, known: readonly string[]): string[] {
  return Object.keys(v)
    .filter((k) => !known.includes(k))
    .map((k) => `unknown field "${k}"`)
}

function pairProblems(v: Raw, fields: readonly string[]): string[] {
  return fields.filter((f) => !pair(v[f]).pt || !pair(v[f]).en).map((f) => `"${f}" needs a text in "pt" and in "en"`)
}

function programProblems(p: Raw): string[] {
  const out = unknownKeys(p, PROGRAM_KEYS)
  for (const f of ['name', 'commission', 'countries']) if (!text(p[f])) out.push(`"${f}" is missing`)
  for (const f of ['site', 'signup', 'source']) if (!isHttps(p[f])) out.push(`"${f}" must be an https address`)
  if (!isDay(p.checkedAt)) out.push('"checkedAt" must be a day, as 2026-12-24')
  if (p.status !== 'open' && p.status !== 'closed') out.push('"status" must be "open" or "closed"')
  if (!Array.isArray(p.notes) || p.notes.some((n) => !text(n))) out.push('"notes" must be a list of texts')
  const link = text(p.link)
  const form = linkForm(link)
  if (!form) out.push('"link" must be "{id}", "?<parameter>={id}" or an https address with one {id}')
  if (typeof p.affiliateId !== 'string') out.push('"affiliateId" must be a text; leave it "" until the program approves you')
  else if (p.affiliateId !== p.affiliateId.trim()) out.push('"affiliateId" has a space at the start or the end')
  else if (p.affiliateId && form && !goodId(link, p.affiliateId))
    out.push(form === 'own' ? '"affiliateId" must be the whole https link the program gave you' : '"affiliateId" must be only the code, not the whole link')
  else if (p.affiliateId && (p.affiliateId === p.site || p.affiliateId === p.signup)) out.push('"affiliateId" is the public address of the program, not your own link')
  return out
}

function idList(v: Raw, field: string, known: ReadonlySet<string>, what: string): string[] {
  if (v[field] === undefined) return []
  if (!Array.isArray(v[field])) return [`"${field}" must be a list`]
  return list(v[field])
    .filter((id) => typeof id !== 'string' || !known.has(id))
    .map((id) => `"${field}" cites ${JSON.stringify(id)}, which is not ${what} of the catalog`)
}

function productProblems(p: Raw, programs: ReadonlySet<string>, needs: ReadonlySet<string>, ids: CatalogIds): string[] {
  const out = [...unknownKeys(p, PRODUCT_KEYS), ...pairProblems(p, ['what', 'who', 'why', 'watch'])]
  if (!text(p.name)) out.push('"name" is missing')
  if (!isHttps(p.url)) out.push('"url" must be an https address')
  if (p.itemUrl !== undefined && !(typeof p.itemUrl === 'string' && p.itemUrl.includes('{vram}') && isHttps(p.itemUrl.replaceAll('{vram}', '8')))) out.push('"itemUrl" must be an https address with {vram}')
  if (!programs.has(text(p.program))) out.push('"program" is not a program of this file')
  if (!needs.has(text(p.need))) out.push('"need" is not a need of this file')
  if (p.when !== 'always' && p.when !== 'wont-run') out.push('"when" must be "always" or "wont-run"')
  if (p.withoutId !== 'plain' && p.withoutId !== 'hide') out.push('"withoutId" must be "plain" or "hide"')
  if (p.ptOnly !== undefined && typeof p.ptOnly !== 'boolean') out.push('"ptOnly" must be true or false')
  if (p.vram !== undefined && !(Number.isInteger(p.vram) && (p.vram as number) > 0)) out.push('"vram" must be a whole number of GB')
  out.push(...idList(p, 'items', ids.items, 'an item'), ...idList(p, 'packs', ids.packs, 'a pack'), ...idList(p, 'categories', ids.categories, 'a category'))
  return out
}

/** Every problem of the file against the catalog, each with the entry it is in (R1, R2). */
export function affiliateProblems(data: unknown, ids: CatalogIds): string[] {
  const d = obj(data)
  if (d.version !== 1 || !Array.isArray(d.programs) || !Array.isArray(d.needs) || !Array.isArray(d.products)) return ['the file must be { "version": 1, "programs": [...], "needs": [...], "products": [...] }']
  const out: string[] = []
  const check = (entries: unknown[], kind: string, problems: (v: Raw) => string[]) => {
    const seen = new Set<string>()
    entries.forEach((e, i) => {
      const v = obj(e)
      const id = text(v.id)
      const where = `${kind} ${id || i + 1}`
      if (!ID.test(id)) out.push(`${where}: "id" must be lowercase letters, digits and dashes`)
      else if (seen.has(id)) out.push(`${where}: repeated id`)
      seen.add(id)
      for (const p of problems(v)) out.push(`${where}: ${p}`)
    })
    return seen
  }
  const programs = check(d.programs, 'program', programProblems)
  const needs = check(d.needs, 'need', (n) => [...unknownKeys(n, NEED_KEYS), ...pairProblems(n, ['name', 'intro']), ...idList(n, 'free', ids.items, 'an item')])
  check(d.products, 'product', (p) => productProblems(p, programs, needs, ids))
  return out
}

/**
 * The affiliate address of an `itemUrl`, with its `{vram}` kept. Only a parameter program takes another address: the
 * others always open their own link, so they have none.
 */
function paidItemUrl(program: unknown, itemUrl: string): string {
  if (linkForm(text(obj(program).link)) !== 'param') return ''
  // The URL parser would escape the braces.
  const mark = '--vram--'
  return affiliateUrl(program, itemUrl.replaceAll('{vram}', mark)).replaceAll(mark, '{vram}')
}

/** Same order for everyone: by name, whatever the program pays (R5). */
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

/**
 * What the screens show: the needs in the file's order and the products by name. A product of a program with no id goes
 * with its plain address (`withoutId: "plain"`) or stays out (`"hide"`), and never as an affiliate link (R3).
 */
export function readRecommendations(data: unknown): Recommendations {
  const d = obj(data)
  const programs = new Map(list(d.programs).map((p) => [text(obj(p).id), obj(p)]))
  const products: Recommendation[] = []
  for (const entry of list(d.products)) {
    const p = obj(entry)
    const program = programs.get(text(p.program))
    const plain = text(p.url)
    const paid = affiliateUrl(program, plain)
    if (!isHttps(plain) || (!paid && p.withoutId !== 'plain')) continue
    const itemUrl = text(p.itemUrl)
    products.push({
      id: text(p.id),
      name: text(p.name),
      need: text(p.need),
      url: paid || plain,
      affiliate: !!paid,
      program: text(p.program),
      what: pair(p.what),
      who: pair(p.who),
      why: pair(p.why),
      watch: pair(p.watch),
      items: strings(p.items),
      packs: strings(p.packs),
      categories: strings(p.categories),
      vram: typeof p.vram === 'number' ? p.vram : 0,
      when: p.when === 'always' ? 'always' : 'wont-run',
      ptOnly: p.ptOnly === true,
      itemUrl: paid && itemUrl ? paidItemUrl(program, itemUrl) : itemUrl,
    })
  }
  products.sort(byName)
  const needs = list(d.needs).map((n) => ({ id: text(obj(n).id), name: pair(obj(n).name), intro: pair(obj(n).intro), free: strings(obj(n).free) }))
  return { needs, products }
}

/** The cloud GPU offer of the manager's feed: the first cloud GPU product, by name, with an affiliate link; or none (R10). */
export function cloudOffer(data: unknown): { name: string; url: string } {
  const p = readRecommendations(data).products.find((x) => x.need === 'cloud-gpu' && x.affiliate)
  return p ? { name: p.name, url: p.url } : { name: '', url: '' }
}

/** What decides whether a product relates to an item. */
export interface RelatedItem {
  id: string
  cats?: readonly string[]
  req?: { r?: number }
}

/** The product relates to the item: named by id, by category or by the GPU memory the item asks for (R7). */
export function relatesTo(p: Recommendation, item: RelatedItem, runsBadly: boolean): boolean {
  if (p.when === 'wont-run' && !runsBadly) return false
  return p.items.includes(item.id) || p.categories.some((c) => item.cats?.includes(c) ?? false) || (p.vram > 0 && (item.req?.r ?? 0) >= p.vram)
}
