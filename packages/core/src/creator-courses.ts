// The courses of the catalog's creators (docs/specs/site/creator-courses.md): data/creator-courses.json, curated by
// hand from a request on GitHub. A course belongs to a creator whose videos the catalog links; the site shows it on the
// creator's page and marks the creator on the community page. The data build stops on any problem (R2); the site reads
// the same file again with the same rule and keeps only the courses that pass (R3).

export interface CreatorCourse {
  /** The creator's channel, as the catalog writes it in a video's `channel`, without a trailing slash. */
  channel: string
  title: string
  /** The course's sales page, https. */
  url: string
  /** The sales page's host without "www.", shown beside the title. */
  host: string
  /** The language the course is taught in. */
  lang: 'pt' | 'en'
  /** The link pays a commission to the person who keeps the project (site/legal-pages.md R28). */
  affiliate: boolean
  /** The English title, when the course has one. */
  en?: { title: string }
}

/** At most this many courses per channel (R1). */
export const COURSES_PER_CHANNEL = 3

/** The longest title, in characters (R1). */
export const COURSE_TITLE_MAX = 120

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** The channel address compared without a trailing slash and in lowercase. */
export const sameChannel = (a: string, b: string): boolean => text(a).replace(/\/+$/, '').toLowerCase() === text(b).replace(/\/+$/, '').toLowerCase()

/** The host of an https address with no space, without "www."; '' for anything else. */
export function courseHost(url: unknown): string {
  const s = text(url)
  if (!/^https:\/\/\S+$/.test(s)) return ''
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && u.hostname ? u.hostname.replace(/^www\./, '') : ''
  } catch {
    return ''
  }
}

/** The problems of one entry, each without the entry's name. */
function entryProblems(c: unknown, channels: readonly string[]): string[] {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['not an object']
  const e = c as Record<string, unknown>
  const out: string[] = []
  if (!channels.some((ch) => sameChannel(ch, text(e.channel)))) out.push('"channel" is not the channel of a creator whose videos the catalog links')
  const title = text(e.title)
  if (!title) out.push('"title" is missing')
  else if (title.length > COURSE_TITLE_MAX) out.push(`"title" is longer than ${COURSE_TITLE_MAX} characters`)
  if (!courseHost(e.url)) out.push('"url" must be an https address with no space')
  if (e.lang !== 'pt' && e.lang !== 'en') out.push('"lang" must be "pt" or "en"')
  if (e.affiliate !== undefined && typeof e.affiliate !== 'boolean') out.push('"affiliate" must be true or false')
  if (e.en !== undefined) {
    const en = e.en as Record<string, unknown> | null
    const enTitle = en && typeof en === 'object' && !Array.isArray(en) ? text(en.title) : ''
    if (!enTitle) out.push('"en" must be { "title": "..." }')
    else if (enTitle.length > COURSE_TITLE_MAX) out.push(`"en.title" is longer than ${COURSE_TITLE_MAX} characters`)
  }
  return out
}

const listOf = (data: unknown): unknown[] | null => {
  const d = data as { version?: unknown; courses?: unknown } | null
  return d && typeof d === 'object' && d.version === 1 && Array.isArray(d.courses) ? d.courses : null
}

/**
 * Every problem of the file against the channels of the catalog (R1, R2): the shape, each entry, a repeated address
 * and more than COURSES_PER_CHANNEL courses on one channel. An empty list has none.
 */
export function creatorCourseProblems(data: unknown, channels: readonly string[]): string[] {
  const list = listOf(data)
  if (!list) return ['the file must be { "version": 1, "courses": [...] }']
  const out: string[] = []
  const urls = new Set<string>()
  const perChannel = new Map<string, number>()
  list.forEach((c, i) => {
    const where = `course ${i + 1}`
    for (const p of entryProblems(c, channels)) out.push(`${where}: ${p}`)
    const e = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>
    const url = text(e.url)
    if (url && urls.has(url)) out.push(`${where}: the same "url" as an earlier course`)
    if (url) urls.add(url)
    const key = text(e.channel).replace(/\/+$/, '').toLowerCase()
    if (key) {
      const n = (perChannel.get(key) ?? 0) + 1
      perChannel.set(key, n)
      if (n === COURSES_PER_CHANNEL + 1) out.push(`${where}: more than ${COURSES_PER_CHANNEL} courses on ${text(e.channel)}`)
    }
  })
  return out
}

/**
 * The courses that pass, in the file's order (R3): an entry with a problem is left out, as is a repeated address and
 * any course after the first COURSES_PER_CHANNEL of its channel. The channel is written as the catalog writes it.
 */
export function readCreatorCourses(data: unknown, channels: readonly string[]): CreatorCourse[] {
  const list = listOf(data) ?? []
  const out: CreatorCourse[] = []
  const urls = new Set<string>()
  const perChannel = new Map<string, number>()
  for (const c of list) {
    if (entryProblems(c, channels).length) continue
    const e = c as Record<string, unknown>
    const url = text(e.url)
    const channel = channels.find((ch) => sameChannel(ch, text(e.channel)))!.trim().replace(/\/+$/, '')
    const key = channel.toLowerCase()
    const n = perChannel.get(key) ?? 0
    if (urls.has(url) || n >= COURSES_PER_CHANNEL) continue
    urls.add(url)
    perChannel.set(key, n + 1)
    const enTitle = e.en ? text((e.en as Record<string, unknown>).title) : ''
    out.push({ channel, title: text(e.title), url, host: courseHost(url), lang: e.lang as 'pt' | 'en', affiliate: e.affiliate === true, ...(enTitle ? { en: { title: enTitle } } : {}) })
  }
  return out
}

/** A channel the creator pages accept (site/community-hub.md R15): YouTube or Instagram, no query, fragment or space. */
const CHANNEL = /^https:\/\/www\.(youtube|instagram)\.com\/[^\s?#]+$/

/** The channels of the creators in a catalog's items: every video's `channel` on YouTube or Instagram, as written. */
export function catalogChannels(items: readonly { videos?: readonly { channel?: unknown }[] }[]): string[] {
  const out: string[] = []
  for (const m of items) for (const v of m.videos ?? []) if (typeof v.channel === 'string' && CHANNEL.test(v.channel.trim().replace(/\/+$/, ''))) out.push(v.channel.trim())
  return out
}
