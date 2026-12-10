// What the newsletter pages and the feed work out from an issue: its week in words and as a date, its title in the
// page language and where each of its links goes (site/newsletter.md R1, R5, R6, R11). Pure, so the list, the issue
// page, the metadata and the feed share it.
import { NEWSLETTER_WEEK_RE, type NewsletterIssue } from '@specialist-agent/core/newsletter'
import type { Translator } from './i18n/translate'

/** What the list and the links between issues need of an issue. */
export type IssueSummary = Pick<NewsletterIssue, 'week' | 'title' | 'titleEn'>

/** `2026-W50` as its year and its week number; null when it is not an ISO week. */
export function weekParts(week: string): { year: number; number: number } | null {
  return NEWSLETTER_WEEK_RE.test(week) ? { year: Number(week.slice(0, 4)), number: Number(week.slice(6)) } : null
}

const DAY_MS = 86_400_000

/**
 * The Friday of an ISO week, as `2026-12-11`: the day the draft of the week is written, which the feed takes as the
 * date of an issue, since an issue has none of its own (R11). Week 1 is the week of January 4. Null when the week
 * cannot be read.
 */
export function weekFriday(week: string): string | null {
  const w = weekParts(week)
  if (!w) return null
  const jan4 = Date.UTC(w.year, 0, 4)
  const firstMonday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY_MS
  return new Date(firstMonday + ((w.number - 1) * 7 + 4) * DAY_MS).toISOString().slice(0, 10)
}

/** "Semana 50 de 2026", "Week 50 of 2026"; a week that cannot be read comes out as it is. */
export function weekLabel(T: Translator, week: string): string {
  const w = weekParts(week)
  return w ? T.t('nl.week', { n: w.number, y: w.year }) : week
}

/** The title in English when the issue has one, otherwise the title it was written with (R6). */
export const issueTitle = (issue: IssueSummary, en: boolean): string => (en && issue.titleEn) || issue.title

/** The language to mark that title with: Portuguese on the English screen, when the issue has no English title (R6). */
export const titleLang = (issue: IssueSummary, en: boolean): 'pt-BR' | undefined => (en && !issue.titleEn ? 'pt-BR' : undefined)

/**
 * Where a link of the body goes (R5): `path` for an address of this site, which the page follows in the same tab;
 * `href` for any other https address, which opens in a new tab; null for anything else, which shows as text.
 * `site` is `marca.url`; without it every link goes out.
 */
export function linkTarget(href: string, site: string): { path: string } | { href: string } | null {
  if (!href.startsWith('https://')) return null
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  let origin = ''
  try {
    origin = new URL(site).origin
  } catch {
    // no site address
  }
  if (url.origin !== origin) return { href }
  // One slash at the start: a browser reads a path that starts with two (`//evil.example/x`) as another host.
  return { path: url.pathname.replace(/^\/+/, '/') + url.search + url.hash }
}
