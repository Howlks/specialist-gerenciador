// The JSON Feed 1.1 of the news page, /feed.json, built at site build time from the same entries (site/news.md R8).
// The same data gives the same file: every date comes from the entries.
import { cardText } from '@/features/news/news-text'
import { createTranslator } from '@/lib/i18n/translate'
import type { NewsEntry } from '@/features/news/news'
import { NEWS_FEED, NEWS_ROUTE } from '@/lib/seo'

/** How many entries the feed carries (R8). */
export const NEWS_FEED_SIZE = 50

/**
 * The feed: up to the 50 newest entries, each with its title and text in Portuguese and English, the address it leads
 * to, its date at 12:00 UTC and its kind as a tag. Without `brand.url`, the addresses of the site are paths.
 */
export function newsFeedJson(url: string, brand: string, entries: readonly NewsEntry[]): string {
  const u = String(url || '').replace(/\/$/, '')
  const pt = createTranslator('pt', 0)
  const en = createTranslator('en', 0)
  const abs = (href: string) => (href.startsWith('https://') ? href : `${u}${href}`)
  const items = entries.slice(0, NEWS_FEED_SIZE).map((e) => {
    const a = cardText(e, pt)
    const b = cardText(e, en)
    const line = (x: typeof a, lang: 'pt' | 'en') => [`${x.label}: ${x.title}.`, x.detail, ...(e.release?.notes[lang] || [])].filter(Boolean).join(' ')
    return {
      id: e.key,
      url: abs(e.href),
      title: `${a.label}: ${a.title} · ${b.label}: ${b.title}`,
      content_text: `${line(a, 'pt')}\n\n${line(b, 'en')}`,
      date_published: `${e.date}T12:00:00Z`,
      tags: [e.kind],
    }
  })
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: `${brand} · Novidades`,
    home_page_url: abs(NEWS_ROUTE),
    feed_url: abs(NEWS_FEED),
    description: 'O que entrou e mudou no catálogo e no gerenciador · What entered and changed in the catalog and in the manager',
    language: 'pt-BR',
    items,
  }
  return JSON.stringify(feed, null, 1) + '\n'
}
