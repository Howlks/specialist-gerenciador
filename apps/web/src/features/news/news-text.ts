// What a news card says, in the language of a translator: the page and /feed.json use the same words (site/news.md R7, R8).
import { itemById, packById } from '@/lib/catalog'
import { hasKey } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'
import { issueTitle, titleLang } from '@/lib/newsletter'
import type { NewsEntry } from '@/features/news/news'

/** The seal name the site uses for a level, or a dash (R7). */
const sealName = (T: Translator, level: string | null | undefined) => {
  const key = `security.b.${level}`
  return hasKey(key) ? T.t(key) : '—'
}

/** What a card says: the label over the title, the line under it and the link (R7). */
export function cardText(e: NewsEntry, T: Translator): { label: string; title: string; titleLang?: string; detail?: string; action: string } {
  if (e.opened) return { label: T.t('news.opened'), title: T.t('news.openedT', { n: e.opened.items, p: e.opened.packs }), action: T.t('news.explore') }
  if (e.added) {
    const item = itemById(e.added.id)
    return { label: T.t('news.added'), title: item ? T.name(item) : e.added.name, detail: item ? T.kindL(item.kind) : undefined, action: T.t('news.see') }
  }
  if (e.pack) {
    const pack = packById(e.pack)
    return { label: T.t('news.packNew'), title: pack ? T.tx(pack, 'name') || pack.name : e.pack, action: T.t('news.seePack') }
  }
  if (e.release) {
    const r = e.release
    return { label: T.t('news.k.app'), title: r.oldest ? T.t('news.releases', { a: r.oldest, b: r.version }) : T.t('news.release', { v: r.version }), action: T.t('news.notes') }
  }
  if (e.issue) return { label: T.t('news.k.newsletter'), title: issueTitle(e.issue, T.en), titleLang: titleLang(e.issue, T.en), action: T.t('news.read') }
  const c = e.change!
  const item = itemById(c.id)
  const title = item ? T.name(item) : c.name || c.id
  const leads = e.href !== '/explore'
  const action = leads ? T.t('news.seeItem') : T.t('news.explore')
  if (c.kind === 'removed') return { label: T.t('news.removed'), title, action }
  if (c.kind === 'stalled') return { label: T.t(c.reason === 'archived' ? 'news.archived' : 'news.stale'), title, action }
  const parts: string[] = []
  if (c.changes?.seal) parts.push(T.t('news.sealFromTo', { a: sealName(T, c.changes.seal.from), b: sealName(T, c.changes.seal.to) }))
  if (c.changes?.name) parts.push(T.t('news.nameFromTo', { a: c.changes.name.from ?? '—', b: c.changes.name.to ?? '—' }))
  return { label: T.t(c.changes?.seal ? 'news.seal' : 'news.changed'), title, detail: parts.join(' · ') || undefined, action }
}
