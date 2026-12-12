// Reference setups (docs/specs/core/reference-setups.md): a catalog pack built by curation from a public source, with the
// author, the link, the day the source was checked, a summary in curation's own words and the names the catalog lacks.
// Runs in the browser and in Node: no `node:*`, no network. The link is only ever shown; nothing here fetches it.

/** The theme every reference setup carries, and only them (R3). */
export const REFERENCE_THEME = 'reference'
/** A source checked more than this many days ago is stale (R4). */
export const STALE_SOURCE_DAYS = 180
/** The keys `source` accepts (R1). */
export const SOURCE_KEYS = ['author', 'url', 'title', 'checked'] as const
/** Words no reference setup text may carry (R11): the setup is curation's reading, not a promise nor the author's word. */
export const REFERENCE_FORBIDDEN = ['seguro', 'segura', 'safe', 'secure', 'oficial', 'official', 'aprovado pelo autor'] as const

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g
// eslint-disable-next-line no-control-regex
const HAS_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** What a screen shows of a reference setup: every text already free of control characters. */
export interface ReferenceSetup {
  author: string
  url: string
  /** The source's title, or null: the screens then show the host. */
  title: string | null
  host: string
  /** `AAAA-MM-DD`. */
  checked: string
  summary: string
  missing: string[]
  /** Checked more than 180 days ago (R4). */
  stale: boolean
}

/** Milliseconds since 1970 of a real `AAAA-MM-DD` date (UTC), or null for another shape or a date that does not exist. */
export function dayOf(value: unknown): number | null {
  const m = typeof value === 'string' ? DATE_RE.exec(value) : null
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = Date.UTC(y, mo - 1, d)
  const back = new Date(t)
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? t : null
}

/** The day of `today` (a Date or `AAAA-MM-DD`), in UTC, as milliseconds; null when it is neither. */
function todayOf(today: Date | string): number | null {
  if (typeof today === 'string') return dayOf(today)
  const t = today.getTime()
  return Number.isNaN(t) ? null : Math.floor(t / DAY_MS) * DAY_MS
}

/** Whole days from `checked` to `today`; null when either is not a date. */
export function daysSince(checked: unknown, today: Date | string): number | null {
  const a = dayOf(checked)
  const b = todayOf(today)
  return a === null || b === null ? null : Math.round((b - a) / DAY_MS)
}

/** True after 180 days (day 180 is still fresh, day 181 is stale). */
export const isStale = (checked: unknown, today: Date | string): boolean => (daysSince(checked, today) ?? 0) > STALE_SOURCE_DAYS

/**
 * The host of a source link the catalog accepts (R2), or null: `https:`, up to 300 characters, no space, no user or
 * password, and a host with a dot that is neither an IP number nor `localhost`.
 */
export function sourceHost(url: unknown): string | null {
  if (typeof url !== 'string' || url.length > 300 || /\s/.test(url) || !url.startsWith('https://')) return null
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase()
  if (u.protocol !== 'https:' || u.username || u.password) return null
  if (!host.includes('.') || host.startsWith('[') || IPV4_RE.test(host) || host === 'localhost' || host.endsWith('.localhost')) return null
  return host
}

const clean = (v: unknown): string => (typeof v === 'string' ? v.replace(CONTROL_RE, ' ').trim() : '')

/**
 * The reference setup of a pack (R6), or null when the pack has no `source` with an `author`, an accepted `https:` link and
 * a real `checked` date. `summary` comes from `en.summary` in English and falls back to the Portuguese one.
 */
export function referenceOfPack(pack: unknown, lang: string, today: Date | string = new Date()): ReferenceSetup | null {
  if (!isObj(pack) || !isObj(pack.source)) return null
  const src = pack.source
  const author = clean(src.author)
  const host = sourceHost(src.url)
  if (!author || !host || dayOf(src.checked) === null) return null
  const en = isObj(pack.en) ? pack.en : {}
  const summary = clean((lang === 'en' && en.summary) || pack.summary)
  const missing = Array.isArray(pack.missing) ? pack.missing.map(clean).filter(Boolean) : []
  return { author, url: src.url as string, title: clean(src.title) || null, host, checked: src.checked as string, summary, missing, stale: isStale(src.checked, today) }
}

/** The reference setups of a catalog whose source is stale, for the list `node scripts/validate.mjs` prints (R4). */
export function staleSources(packs: unknown, today: Date | string): { id: string; checked: string }[] {
  if (!Array.isArray(packs)) return []
  return packs.flatMap((p) => (isObj(p) && isObj(p.source) && typeof p.id === 'string' && dayOf(p.source.checked) !== null && isStale(p.source.checked, today) ? [{ id: p.id, checked: String(p.source.checked) }] : []))
}

const words = (text: string) => REFERENCE_FORBIDDEN.filter((w) => new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'iu').test(text))
const textOk = (v: unknown, min: number, max: number) => typeof v === 'string' && [...v.trim()].length >= min && [...v].length <= max && !HAS_CONTROL_RE.test(v)

/**
 * What the build refuses in a pack (R1 to R3), each as a line that says what to fix. `themes` is the catalog's `temas`
 * (with the English ones in `enThemes`), `today` the build's clock: a `checked` after it is refused.
 */
export function referenceProblems(pack: Obj, where: string, today: Date | string): string[] {
  const out: string[] = []
  const en = isObj(pack.en) ? pack.en : {}
  const src = pack.source
  if (src === undefined) {
    if (pack.summary !== undefined || en.summary !== undefined) out.push(`${where}: "summary" is only for a reference setup (a pack with "source")`)
    if (pack.missing !== undefined) out.push(`${where}: "missing" is only for a reference setup (a pack with "source")`)
    if (pack.theme === REFERENCE_THEME) out.push(`${where}: the theme "${REFERENCE_THEME}" is only for a reference setup (a pack with "source")`)
    return out
  }
  if (!isObj(src)) return [`${where}: "source" must be an object { author, url, title?, checked }`]
  for (const k of Object.keys(src)) if (!(SOURCE_KEYS as readonly string[]).includes(k)) out.push(`${where}: "source.${k}" does not exist (author, url, title, checked)`)
  if (!textOk(src.author, 1, 120)) out.push(`${where}: "source.author" is a name of 1 to 120 characters, with no control character`)
  if (src.title !== undefined && !textOk(src.title, 1, 200)) out.push(`${where}: "source.title" is a text of up to 200 characters, with no control character`)
  if (!sourceHost(src.url)) out.push(`${where}: "source.url" must be an https:// link of up to 300 characters, with no space, user or password, and a host with a dot that is not an IP number nor localhost`)
  const checked = dayOf(src.checked)
  const now = todayOf(today)
  if (checked === null) out.push(`${where}: "source.checked" must be a real date AAAA-MM-DD (the day curation read the source)`)
  else if (now !== null && checked > now) out.push(`${where}: "source.checked" (${String(src.checked)}) is after today`)
  for (const [field, value] of [['summary', pack.summary], ['en.summary', en.summary]] as const) {
    if (!textOk(value, 40, 600)) out.push(`${where}: "${field}" is curation's summary, 40 to 600 characters, with no control character`)
    else if (words(value as string).length) out.push(`${where}: "${field}" uses ${words(value as string).map((w) => `"${w}"`).join(', ')}; a reference setup never says it`)
  }
  const mods = Array.isArray(pack.mods) ? pack.mods.length : 0
  if (mods < 2 || mods > 15) out.push(`${where}: a reference setup has 2 to 15 items in "mods"`)
  if (pack.theme !== REFERENCE_THEME) out.push(`${where}: a reference setup has "theme": "${REFERENCE_THEME}"`)
  if (pack.house !== undefined) out.push(`${where}: a reference setup is not an in-house pack ("house")`)
  if (pack.missing !== undefined) {
    const list = pack.missing
    if (!Array.isArray(list) || !list.length || list.length > 8 || !list.every((x) => textOk(x, 2, 60))) out.push(`${where}: "missing" is a list of 1 to 8 names of 2 to 60 characters, with no control character`)
  }
  return out
}

/** The `reference` theme, when the catalog has it, exists in `themes` and in `en.themes`, at the end of both (R3). */
export function referenceThemeProblems(themes: unknown, enThemes: unknown): string[] {
  const pt = isObj(themes) ? Object.keys(themes) : []
  const en = isObj(enThemes) ? Object.keys(enThemes) : []
  if (!pt.includes(REFERENCE_THEME) && !en.includes(REFERENCE_THEME)) return []
  const out: string[] = []
  if (pt.at(-1) !== REFERENCE_THEME) out.push(`themes: "${REFERENCE_THEME}" must be the last theme`)
  if (isObj(enThemes) && en.at(-1) !== REFERENCE_THEME) out.push(`en.themes: "${REFERENCE_THEME}" must be the last theme`)
  return out
}
