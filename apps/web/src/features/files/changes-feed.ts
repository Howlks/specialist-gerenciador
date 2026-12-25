// The RSS 2.0 feed of catalog changes, /feed.xml, built at site build time from data/changes.json
// (operations/catalog-changes-feed.md R9 to R13). The same data gives the same file: every date comes from the entries.
import { ID_RE } from '@specialist-agent/core/catalog'
import { sealWords } from '@specialist-agent/core/seal-texts'
import { itemRoute } from '@/lib/seo'

export type ChangeKind = 'added' | 'removed' | 'updated' | 'stalled'

export interface ChangeEntry {
  date: string
  kind: ChangeKind
  id: string
  name: string
  changes?: Partial<Record<'seal' | 'version' | 'name', { from: string | null; to: string | null }>>
  reason?: 'archived' | 'stale'
}

/** How many entries the feed shows (R10). */
export const FEED_SIZE = 50
const KINDS: ChangeKind[] = ['added', 'removed', 'updated', 'stalled']
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The entries the feed can show, newest first as stored; a malformed one is skipped (R11). */
export function feedEntries(raw: unknown): ChangeEntry[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { entries?: unknown }).entries) ? (raw as { entries: unknown[] }).entries : []
  return list.filter((x): x is ChangeEntry => {
    if (!x || typeof x !== 'object') return false
    const e = x as Partial<ChangeEntry>
    return typeof e.date === 'string' && DAY.test(e.date) && KINDS.includes(e.kind as ChangeKind) && typeof e.id === 'string' && ID_RE.test(e.id)
  })
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
const rfc822 = (day: string) => new Date(`${day}T12:00:00Z`).toUTCString()
/** The seal in the words of the cards, or a dash. */
export const sealName = (seal: string | null | undefined, lang: 0 | 1) => sealWords(seal, lang).join(lang ? ' and ' : ' e ') || '—'
const short = (commit: string | null | undefined) => (commit ? commit.slice(0, 7) : '—')

/** Title and description of one entry, in Portuguese and English. */
function texts(e: ChangeEntry): { title: string; pt: string; en: string } {
  const name = e.name || e.id
  if (e.kind === 'added') return { title: `${name}: entrou no catálogo · added to the catalog`, pt: `${name} entrou no catálogo.`, en: `${name} was added to the catalog.` }
  if (e.kind === 'removed') return { title: `${name}: saiu do catálogo · removed from the catalog`, pt: `${name} saiu do catálogo.`, en: `${name} was removed from the catalog.` }
  if (e.kind === 'stalled') {
    return e.reason === 'archived'
      ? { title: `${name}: projeto arquivado · project archived`, pt: `O repositório de ${name} foi arquivado e não recebe mais mudanças.`, en: `${name}'s repository was archived and no longer gets changes.` }
      : { title: `${name}: sem atualização há mais de um ano · no update in over a year`, pt: `O repositório de ${name} está há mais de um ano sem mudanças.`, en: `${name}'s repository has had no changes for over a year.` }
  }
  const c = e.changes || {}
  const pt: string[] = []
  const en: string[] = []
  if (c.seal) {
    pt.push(`selo de ${sealName(c.seal.from, 0)} para ${sealName(c.seal.to, 0)}`)
    en.push(`seal from ${sealName(c.seal.from, 1)} to ${sealName(c.seal.to, 1)}`)
  }
  if (c.version) {
    pt.push(`versão analisada de ${short(c.version.from)} para ${short(c.version.to)}`)
    en.push(`analyzed version from ${short(c.version.from)} to ${short(c.version.to)}`)
  }
  if (c.name) {
    pt.push(`nome de ${c.name.from ?? '—'} para ${c.name.to ?? '—'}`)
    en.push(`name from ${c.name.from ?? '—'} to ${c.name.to ?? '—'}`)
  }
  return { title: `${name}: mudou · changed`, pt: `${name} mudou: ${pt.join('; ') || 'detalhes'}.`, en: `${name} changed: ${en.join('; ') || 'details'}.` }
}

/** A stable id for an entry: its date, kind, id and new values. */
function guid(e: ChangeEntry): string {
  const values = Object.entries(e.changes || {}).map(([k, v]) => `${k}=${v?.to ?? ''}`)
  return [e.date, e.kind, e.id, ...values, ...(e.reason ? [e.reason] : [])].join(':')
}

/**
 * The feed: up to the 50 newest entries. Without `brand.url`, links are paths (R11). With `currentIds`, the ids of the
 * catalog being built, an entry of an item that is no longer there links to Explore, since its page is gone (R10).
 */
export function changesFeedXml(url: string, brand: string, raw: unknown, currentIds?: Iterable<string>): string {
  const u = String(url || '').replace(/\/$/, '')
  const entries = feedEntries(raw).slice(0, FEED_SIZE)
  const current = currentIds ? new Set(currentIds) : null
  const newest = entries[0]?.date
  const items = entries.map((e) => {
    const { title, pt, en } = texts(e)
    const gone = e.kind === 'removed' || (current !== null && !current.has(e.id))
    const link = u + (gone ? '/explore' : itemRoute(e.id))
    return (
      `  <item>\n` +
      `   <title>${esc(title)}</title>\n` +
      `   <link>${esc(link)}</link>\n` +
      `   <guid isPermaLink="false">${esc(guid(e))}</guid>\n` +
      `   <pubDate>${rfc822(e.date)}</pubDate>\n` +
      `   <category>${e.kind}</category>\n` +
      `   <description>${esc(`${pt} ${en}`)}</description>\n` +
      `  </item>`
    )
  })
  const dates = newest ? `  <pubDate>${rfc822(newest)}</pubDate>\n  <lastBuildDate>${rfc822(newest)}</lastBuildDate>\n` : ''
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n` +
    ` <channel>\n` +
    `  <title>${esc(`${brand} · Mudanças no catálogo`)}</title>\n` +
    `  <link>${esc(`${u}/explore`)}</link>\n` +
    `  <atom:link href="${esc(`${u}/feed.xml`)}" rel="self" type="application/rss+xml"/>\n` +
    `  <description>${esc('O que entrou, saiu, mudou de selo, de versão ou de nome, ou parou no catálogo. What was added, removed, changed seal, version or name, or stopped in the catalog.')}</description>\n` +
    `  <language>pt-BR</language>\n` +
    dates +
    items.map((x) => x + '\n').join('') +
    ` </channel>\n` +
    `</rss>\n`
  )
}
