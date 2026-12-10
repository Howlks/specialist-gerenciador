// The RSS 2.0 feed of the published newsletters, /newsletter.xml, built at site build time from the issues of
// catalog/newsletter.json (site/newsletter.md R10, R11). The same data gives the same file: every date comes from
// the week of an issue.
import type { NewsletterBlock, NewsletterInline, NewsletterIssue } from '@specialist-agent/core/newsletter'
import { newsletter } from '@/lib/i18n/texts/newsletter'
import { linkTarget, weekFriday } from '@/lib/newsletter'
import { NEWSLETTER_FEED, NEWSLETTER_ROUTE, newsletterRoute } from '@/lib/seo'

/** How many issues the feed shows (R10). */
export const NEWSLETTER_FEED_SIZE = 20

/** A text as the content of an element or of an attribute, in XML and in HTML alike. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const rfc822 = (day: string) => new Date(`${day}T12:00:00Z`).toUTCString()

/**
 * A line of the body as HTML: text, code and links. A feed is read out of the site, so a link has its full address:
 * one to this site goes to the page its issue page goes to (R5), any other stays as typed. An address that is not
 * https shows its text (R11). `site` is `marca.url`.
 */
const inline = (parts: readonly NewsletterInline[], site: string) =>
  parts
    .map((part) => {
      const text = part.code ? `<code>${esc(part.text)}</code>` : esc(part.text)
      const to = part.href ? linkTarget(part.href, site) : null
      // A path comes only with a site address that can be read, so the address here can be built.
      return to ? `<a href="${esc('path' in to ? new URL(to.path, site).href : to.href)}">${text}</a>` : text
    })
    .join('')

function block(b: NewsletterBlock, site: string): string {
  if (b.type === 'heading') return `<h${b.level}>${inline(b.content, site)}</h${b.level}>`
  if (b.type === 'paragraph') return `<p>${inline(b.content, site)}</p>`
  const items = b.items.map((item) => `<li>${inline(item, site)}</li>`).join('')
  if (!b.ordered) return `<ul>${items}</ul>`
  return `<ol${b.start === undefined ? '' : ` start="${Number(b.start)}"`}>${items}</ol>`
}

/** The body of an issue as HTML, one block per line: the same elements as its page (R4, R11). */
const issueHtml = (issue: NewsletterIssue, site: string) => issue.blocks.map((b) => block(b, site)).join('\n')

/**
 * The feed: up to the 20 newest issues, in the order given (newest first). Without `marca.url` the addresses of the
 * site are paths. An issue whose week cannot be read has no date and no page: it is left out.
 */
export function newsletterFeedXml(url: string, brand: string, issues: readonly NewsletterIssue[]): string {
  const u = String(url || '').replace(/\/$/, '')
  const dated = issues.flatMap((issue) => {
    const day = weekFriday(issue.week)
    return day ? [{ issue, date: rfc822(day) }] : []
  })
  const shown = dated.slice(0, NEWSLETTER_FEED_SIZE)
  const items = shown.map(
    ({ issue, date }) =>
      `  <item>\n` +
      `   <title>${esc(issue.title)}</title>\n` +
      `   <link>${esc(u + newsletterRoute(issue.week))}</link>\n` +
      `   <guid isPermaLink="false">newsletter:${esc(issue.week)}</guid>\n` +
      `   <pubDate>${date}</pubDate>\n` +
      `   <description>${esc(issueHtml(issue, u))}</description>\n` +
      `  </item>\n`,
  )
  const newest = shown[0]?.date
  const dates = newest ? `  <pubDate>${newest}</pubDate>\n  <lastBuildDate>${newest}</lastBuildDate>\n` : ''
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n` +
    ` <channel>\n` +
    `  <title>${esc(`${brand} · Newsletter`)}</title>\n` +
    `  <link>${esc(u + NEWSLETTER_ROUTE)}</link>\n` +
    `  <atom:link href="${esc(u + NEWSLETTER_FEED)}" rel="self" type="application/rss+xml"/>\n` +
    `  <description>${esc(newsletter['nl.sub'].join(' '))}</description>\n` +
    `  <language>pt-BR</language>\n` +
    dates +
    items.join('') +
    ` </channel>\n` +
    `</rss>\n`
  )
}
