// The entries of the news page and of /feed.json (site/news.md), built at site build time from the data: the day each
// item and pack entered the catalog (`added`), the other catalog changes (data/changes.json), the product releases
// (catalog/repo.json) and the published newsletters. The same data gives the same list: no date comes from the clock.
import { feedEntries, type ChangeEntry } from '@/features/files/changes-feed'
import type { Item, Pack } from '@/lib/catalog'
import { weekFriday, type IssueSummary } from '@/lib/newsletter'
import { itemRoute, newsletterRoute, packRoute } from '@/lib/seo'

/** The kinds the page filters by, in the order of the chips (R5). */
export const NEWS_KINDS = ['item', 'pack', 'app', 'newsletter'] as const
export type NewsKind = (typeof NEWS_KINDS)[number]

/** What a release brought, for people: the same lines in both languages (R3). */
export interface ReleaseNotes {
  pt: string[]
  en: string[]
}

/** One product release: from catalog/repo.json, with curation's notes when it has them (R3). */
export interface Release {
  version: string
  date: string
  url: string
  notes?: ReleaseNotes
}

/** One card. `href` is a path of the site, apart from a release, which goes to its notes on GitHub (R4). */
export interface NewsEntry {
  kind: NewsKind
  date: string
  key: string
  href: string
  /** An item that entered the catalog after it opened (R2). */
  added?: { id: string; name: string }
  /** Any other catalog change: seal, name, archived or stale, or an item that left (R2). */
  change?: ChangeEntry
  /** The day the catalog opened, with what it had then (R2). */
  opened?: { items: number; packs: number }
  /** A pack that entered the catalog after it opened (R2). */
  pack?: string
  /** The releases of one day: the newest version, the oldest when there was more than one, and their notes (R3). */
  release?: { version: string; oldest?: string; notes: ReleaseNotes }
  issue?: IssueSummary
}

/** How many notes a card of releases lists (R3). */
export const RELEASE_NOTES = 8

/** How many entries the page shows (R6). */
export const NEWS_SIZE = 100

const DAY = /^\d{4}-\d{2}-\d{2}$/
const VERSION = /^\d+\.\d+\.\d+$/

const lines = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === 'string' && n.trim() !== '')

/** The notes of a version in data/release-notes.json: only with the same number of lines in both languages (R3). */
function notesOf(file: unknown, version: string): ReleaseNotes | undefined {
  const all = file && typeof file === 'object' ? (file as { notes?: Record<string, Partial<ReleaseNotes>> }).notes : undefined
  const n = all?.[version]
  return n && lines(n.pt) && lines(n.en) && n.pt.length === n.en.length ? { pt: n.pt, en: n.en } : undefined
}

/**
 * The releases of catalog/repo.json that can be shown; anything malformed is left out (R3). `notes` is
 * data/release-notes.json: the titles GitHub lists are written for who works on the code, so they never show here.
 */
export function releasesOf(repo: unknown, notes?: unknown): Release[] {
  const list = repo && typeof repo === 'object' ? (repo as { releases?: unknown }).releases : undefined
  if (!Array.isArray(list)) return []
  const good = list.filter((r): r is Release => {
    if (!r || typeof r !== 'object') return false
    const x = r as Partial<Release>
    return typeof x.version === 'string' && VERSION.test(x.version) && typeof x.date === 'string' && DAY.test(x.date) && typeof x.url === 'string' && x.url.startsWith('https://github.com/')
  })
  return good.map(({ version, date, url }) => ({ version, date, url, notes: notesOf(notes, version) }))
}

export interface NewsSources {
  items: readonly Item[]
  packs: readonly Pack[]
  changes: unknown
  releases: readonly Release[]
  newsletters: readonly IssueSummary[]
}

/**
 * Every entry, newest first; on the same day, by kind in chip order and then in the order of its source (R2 to R4). The day the catalog
 * opened is the earliest `added`: what entered that day is one card, and only what came later gets a card of its own.
 * An `added` entry of data/changes.json is left out, since the item's own `added` already gives it.
 */
export function newsEntries({ items, packs, changes, releases, newsletters }: NewsSources): NewsEntry[] {
  const out: NewsEntry[] = []
  const days = [...items, ...packs].map((x) => x.added).filter((d): d is string => !!d && DAY.test(d))
  const opening = days.length ? days.reduce((a, b) => (b < a ? b : a)) : null
  if (opening) {
    const at = (x: { added?: string }) => x.added === opening
    out.push({ kind: 'item', date: opening, key: `opened:${opening}`, href: '/explore', opened: { items: items.filter(at).length, packs: packs.filter(at).length } })
    for (const item of items)
      if (item.added && DAY.test(item.added) && item.added > opening) out.push({ kind: 'item', date: item.added, key: `added:${item.id}`, href: itemRoute(item.id), added: { id: item.id, name: item.name } })
    for (const pack of packs) if (pack.added && DAY.test(pack.added) && pack.added > opening) out.push({ kind: 'pack', date: pack.added, key: `pack:${pack.id}`, href: packRoute(pack.id), pack: pack.id })
  }
  const ids = new Set(items.map((item) => item.id))
  for (const change of feedEntries(changes)) {
    if (change.kind === 'added') continue
    const gone = change.kind === 'removed' || !ids.has(change.id)
    out.push({ kind: 'item', date: change.date, key: `change:${change.date}:${change.kind}:${change.id}:${Object.keys(change.changes || {}).join(',')}`, href: gone ? '/explore' : itemRoute(change.id), change })
  }
  // The releases of one day are one card: GitHub gives them newest first, so the first of a day is its newest.
  const byDay = new Map<string, Release[]>()
  for (const r of releases) byDay.set(r.date, [...(byDay.get(r.date) || []), r])
  for (const [date, list] of byDay) {
    const [newest] = list
    const oldest = list.length > 1 ? list[list.length - 1].version : undefined
    out.push({ kind: 'app', date, key: `release:${newest.version}`, href: newest.url, release: { version: newest.version, oldest, notes: { pt: list.flatMap((r) => r.notes?.pt ?? []).slice(0, RELEASE_NOTES), en: list.flatMap((r) => r.notes?.en ?? []).slice(0, RELEASE_NOTES) } } })
  }
  for (const issue of newsletters) {
    const friday = weekFriday(issue.week)
    if (friday) out.push({ kind: 'newsletter', date: friday, key: `newsletter:${issue.week}`, href: newsletterRoute(issue.week), issue: { week: issue.week, title: issue.title, titleEn: issue.titleEn } })
  }
  const order = (k: NewsKind) => NEWS_KINDS.indexOf(k)
  // A stable sort: on the same day and kind, the order of the sources stays (the newest release first, as GitHub gives them).
  return out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : order(a.kind) - order(b.kind)))
}

/** The Monday of the ISO week of a day, `AAAA-MM-DD` (R6). */
export function weekMonday(day: string): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** The entries in weeks, newest first, each under the Monday of its week (R6). */
export function byWeek(entries: readonly NewsEntry[]): { monday: string; entries: NewsEntry[] }[] {
  const weeks: { monday: string; entries: NewsEntry[] }[] = []
  for (const e of entries) {
    const monday = weekMonday(e.date)
    const last = weeks[weeks.length - 1]
    if (last?.monday === monday) last.entries.push(e)
    else weeks.push({ monday, entries: [e] })
  }
  return weeks
}

/** The kind a `?type=` value names, or null for every kind (R5). */
export const kindOf = (value: string | null | undefined): NewsKind | null => (NEWS_KINDS as readonly string[]).includes(value || '') ? (value as NewsKind) : null
