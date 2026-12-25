// The news page: the entries from the data, the weeks, the filter by kind, the cards and /feed.json
// (docs/specs/site/news.md R1 to R9). The releases and the dates here are made up; the items and packs are real ids.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import releaseNotes from '../../../data/release-notes.json'
import { ITEMS, PACKS, type Item, type Pack } from '@/lib/catalog'
import { byWeek, kindOf, newsEntries, releasesOf, weekMonday, type NewsEntry, type Release } from '@/features/news/news'
import { changeState } from '@/lib/state'
import { NewsPage } from '@/features/news/NewsPage'
import { newsFeedJson, NEWS_FEED_SIZE } from '@/features/files/news-feed'
import { SITE_ROUTES } from '@/lib/seo'
import { titleOf } from '@/features/layout/PageTitle'
import { EN, PT, Providers } from './support'

const [i1, i2, i3] = ITEMS
const [p1, p2] = PACKS
const at = <T extends Item | Pack>(x: T, added: string): T => ({ ...x, added })
const R1: Release = { version: '3.21.0', date: '2026-12-12', url: 'https://github.com/Howlks/specialist-gerenciador/releases/tag/v3.21.0', notes: { pt: ['O item mostra os packs dele'], en: ['An item shows its packs'] } }
const R0: Release = { version: '3.20.0', date: '2026-12-08', url: 'https://github.com/Howlks/specialist-gerenciador/releases/tag/v3.20.0' }
const changes = {
  entries: [
    { date: '2026-12-09', kind: 'updated', id: i1.id, name: i1.name, changes: { seal: { from: 'warning', to: 'ok' } } },
    { date: '2026-12-09', kind: 'added', id: i3.id, name: i3.name },
    { date: '2026-12-02', kind: 'removed', id: 'gone-item', name: 'Gone Item' },
    { date: '2026-12-02', kind: 'stalled', id: i2.id, name: i2.name, reason: 'archived' },
    { date: 'ontem', kind: 'updated', id: i1.id, name: i1.name },
  ],
}
const sources = () => ({
  items: [at(i1, '2026-11-01'), at(i2, '2026-11-01'), at(i3, '2026-12-10')],
  packs: [at(p1, '2026-11-01'), at(p2, '2026-12-11')],
  changes,
  releases: [R1, { ...R0, version: '3.9.0', date: '2026-12-12' }, R0],
  newsletters: [{ week: '2026-W50', title: 'Selos da semana', titleEn: 'Seals of the week' }],
})

afterEach(() => {
  window.history.replaceState(null, '', '/')
  act(() => changeState((e) => ({ ...e, lang: 'pt' })))
})

describe('the entries (R2 to R4)', () => {
  it('one card for the day the catalog opened; a card for each item and pack that came later; the other changes, the releases and the issues', () => {
    const list = newsEntries(sources())
    expect(list.map((e) => `${e.date} ${e.kind} ${e.key}`)).toEqual([
      `2026-12-12 app release:3.21.0`,
      `2026-12-11 pack pack:${p2.id}`,
      `2026-12-11 newsletter newsletter:2026-W50`,
      `2026-12-10 item added:${i3.id}`,
      `2026-12-09 item change:2026-12-09:updated:${i1.id}:seal`,
      `2026-12-08 app release:3.20.0`,
      `2026-12-02 item change:2026-12-02:removed:gone-item:`,
      `2026-12-02 item change:2026-12-02:stalled:${i2.id}:`,
      `2026-11-01 item opened:2026-11-01`,
    ])
    expect(list.find((e) => e.opened)?.opened).toEqual({ items: 2, packs: 1 })
  })
  it('each card leads to the page where it is installed; a removed item and an item no longer in the catalog to Explore; a release to its notes', () => {
    const list = newsEntries(sources())
    const href = (key: string) => list.find((e) => e.key.startsWith(key))?.href
    expect(href(`added:${i3.id}`)).toBe(`/items/${i3.id}`)
    expect(href(`pack:${p2.id}`)).toBe(`/packs/${p2.id}`)
    expect(href('change:2026-12-09')).toBe(`/items/${i1.id}`)
    expect(href('change:2026-12-02:removed')).toBe('/explore')
    expect(href('release:3.21.0')).toBe(R1.url)
    expect(href('newsletter:')).toBe('/newsletter/2026-W50')
    expect(href('opened:')).toBe('/explore')
    const noLonger = newsEntries({ ...sources(), items: [at(i2, '2026-11-01')] })
    expect(noLonger.find((e) => e.key.startsWith('change:2026-12-09'))?.href).toBe('/explore')
  })
  it('without any `added`, no opening card and no item or pack card; the changes and releases still come', () => {
    const bare = <T extends Item | Pack>(x: T): T => ({ ...x, added: undefined })
    const list = newsEntries({ ...sources(), items: [bare(i1), bare(i2)], packs: [bare(p1)] })
    expect(list.some((e) => e.opened || e.added || e.pack)).toBe(false)
    expect(list.filter((e) => e.kind === 'app')).toHaveLength(2)
  })
  it('the releases of one day are one card: the newest version, the oldest and their notes', () => {
    const r = newsEntries(sources()).find((e) => e.kind === 'app')!.release
    expect(r).toEqual({ version: '3.21.0', oldest: '3.9.0', notes: R1.notes })
    expect(newsEntries({ ...sources(), releases: [R0] }).find((e) => e.kind === 'app')!.release).toEqual({ version: '3.20.0', oldest: undefined, notes: { pt: [], en: [] } })
  })
  it('the notes come from curation, in both languages; the titles GitHub lists and a half written note never show', () => {
    const raw = { releases: [{ ...R1, notes: ['Drop the old tool names'] }, R0] }
    expect(releasesOf(raw).map((r) => r.notes)).toEqual([undefined, undefined])
    expect(releasesOf(raw, { notes: { '3.21.0': R1.notes, '3.20.0': { pt: ['Só em português'] } } }).map((r) => r.notes)).toEqual([R1.notes, undefined])
    page(newsEntries({ ...sources(), releases: releasesOf(raw) }))
    expect(document.body.textContent).not.toMatch(/Drop the old/)
  })
  it('every note of data/release-notes.json has both languages', () => {
    for (const v of Object.keys(releaseNotes.notes)) expect(releasesOf({ releases: [{ ...R1, version: v }] }, releaseNotes)[0]!.notes, v).toBeTruthy()
  })
  it('a release that is not well formed is left out', () => {
    expect(releasesOf({ releases: [R1, { ...R0, url: 'http://x' }, { ...R0, version: 'v3' }, { ...R0, date: '12/12' }, null] }).map((r) => r.version)).toEqual(['3.21.0'])
    expect(releasesOf({})).toEqual([])
    expect(releasesOf(null)).toEqual([])
  })
})

describe('the weeks and the filter (R5, R6)', () => {
  it('the Monday of a week, across a month and a year', () => {
    expect(weekMonday('2026-12-12')).toBe('2026-12-07')
    expect(weekMonday('2026-12-07')).toBe('2026-12-07')
    expect(weekMonday('2026-12-06')).toBe('2026-11-30')
    expect(weekMonday('2027-01-01')).toBe('2026-12-28')
  })
  it('the entries in weeks, newest first', () => {
    expect(byWeek(newsEntries(sources())).map((w) => [w.monday, w.entries.length])).toEqual([
      ['2026-12-07', 6],
      ['2026-11-30', 2],
      ['2026-10-26', 1],
    ])
  })
  it('only a known kind is a filter', () => {
    expect(kindOf('app')).toBe('app')
    expect(kindOf('tudo')).toBeNull()
    expect(kindOf(null)).toBeNull()
  })
})

const page = (entries: NewsEntry[] = newsEntries(sources())) =>
  render(
    <Providers>
      <NewsPage entries={entries} />
    </Providers>,
  )
const cards = () => screen.getAllByRole('article')

describe('the page (R1, R4 to R7)', () => {
  it('the title, a chip per kind with entries and its count, the weeks as headings and one card per entry', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Novidades' })).toBeTruthy()
    const chips = within(screen.getByRole('group', { name: 'Filtrar por tipo' })).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['Tudo9', 'Projetos5', 'Packs1', 'Gerenciador2', 'Newsletter1'])
    expect(chips[0].getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Semana de 7 de dezembro de 2026', 'Semana de 30 de novembro de 2026', 'Semana de 26 de outubro de 2026'])
    expect(cards()).toHaveLength(9)
  })
  it('a chip shows only its kind and writes ?type= without a history step; "Tudo" brings everything back', () => {
    window.history.replaceState(null, '', '/news?x=1#top')
    const before = window.history.length
    page()
    fireEvent.click(screen.getByRole('button', { name: /^Gerenciador/ }))
    expect(cards()).toHaveLength(2)
    expect(window.location.search).toBe('?x=1&type=app')
    expect(window.location.hash).toBe('#top')
    expect(window.history.length).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: /^Tudo/ }))
    expect(cards()).toHaveLength(9)
    expect(window.location.search).toBe('?x=1')
  })
  it('the address can name a kind', () => {
    window.history.replaceState(null, '', '/news?type=pack')
    page()
    expect(cards()).toHaveLength(1)
    expect(screen.getByRole('button', { name: /^Packs/ }).getAttribute('aria-pressed')).toBe('true')
  })
  it('the cards: the label, the date, the title, the line under it and the link; a release opens its notes in a new tab', () => {
    page()
    const seal = cards().find((c) => c.textContent?.includes('Selo mudou'))!
    expect(seal.textContent).toMatch(/De Revise antes para Analisado/)
    expect(within(seal).getByRole('link', { name: /Ver o projeto/ }).getAttribute('href')).toBe(`/items/${i1.id}`)
    const release = cards().find((c) => c.textContent?.includes('Specialist Agent 3.9.0 a 3.21.0'))!
    const notes = within(release).getByRole('list')
    expect(notes.textContent).toBe('O item mostra os packs dele')
    const link = within(release).getByRole('link', { name: /O que mudou/ })
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([R1.url, '_blank', 'noopener'])
    const opened = cards().find((c) => c.textContent?.includes('O catálogo abriu'))!
    expect(opened.textContent).toMatch(/O catálogo abriu com 2 projetos e 1 packs/)
    expect(within(opened).getByRole('time').getAttribute('dateTime')).toBe('2026-11-01')
    expect(cards().find((c) => c.textContent?.includes('Projeto arquivado'))).toBeTruthy()
    expect(cards().find((c) => c.textContent?.includes('Saiu do catálogo'))?.textContent).toMatch(/Gone Item/)
  })
  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    page()
    expect(screen.getByRole('heading', { level: 1, name: "What's new" })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe('Week of December 7, 2026')
    expect(cards().find((c) => c.textContent?.includes('Seal changed'))?.textContent).toMatch(/From Review first to Analyzed/)
    expect(cards().find((c) => c.textContent?.includes('Newsletter'))?.textContent).toMatch(/Seals of the week/)
  })
  it('with no entry, the page says so and has no chips', () => {
    page([])
    expect(screen.getByText('Nada por aqui ainda.')).toBeTruthy()
    expect(screen.queryByRole('group')).toBeNull()
  })
  it('the route is in the sitemap list and has its tab title', () => {
    expect(SITE_ROUTES).toContain('/news')
    expect(titleOf('/news', PT, 'SA')).toBe('Novidades · SA')
    expect(titleOf('/news', EN, 'SA')).toBe("What's new · SA")
  })
})

describe('/feed.json (R8)', () => {
  it('a JSON Feed 1.1 with the entries, both languages in each, full addresses and the date at noon UTC', () => {
    const feed = JSON.parse(newsFeedJson('https://site.example/', 'SA', newsEntries(sources())))
    expect(feed.version).toBe('https://jsonfeed.org/version/1.1')
    expect([feed.title, feed.home_page_url, feed.feed_url, feed.language]).toEqual(['SA · Novidades', 'https://site.example/news', 'https://site.example/feed.json', 'pt-BR'])
    expect(feed.items).toHaveLength(9)
    const [first] = feed.items
    expect(first).toEqual({
      id: 'release:3.21.0',
      url: R1.url,
      title: 'Versão do gerenciador: Specialist Agent 3.9.0 a 3.21.0 · Manager release: Specialist Agent 3.9.0 to 3.21.0',
      content_text: 'Versão do gerenciador: Specialist Agent 3.9.0 a 3.21.0. O item mostra os packs dele\n\nManager release: Specialist Agent 3.9.0 to 3.21.0. An item shows its packs',
      date_published: '2026-12-12T12:00:00Z',
      tags: ['app'],
    })
    expect(feed.items.find((x: { id: string }) => x.id === `pack:${p2.id}`).url).toBe(`https://site.example/packs/${p2.id}`)
  })
  it('only the 50 newest; without brand.url the addresses of the site are paths', () => {
    const many = Array.from({ length: 60 }, (_, n) => ({ ...R0, version: `3.${n}.0`, date: new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10) }))
    const feed = JSON.parse(newsFeedJson('', 'SA', newsEntries({ ...sources(), releases: many })))
    expect(feed.items).toHaveLength(NEWS_FEED_SIZE)
    expect(feed.home_page_url).toBe('/news')
    expect(feed.items.find((x: { tags: string[] }) => x.tags[0] === 'pack').url).toBe(`/packs/${p2.id}`)
  })
  it('the route gives the builder its entries', async () => {
    const { GET } = await import('@/app/feed.json/route')
    const res = GET()
    expect(res.headers.get('content-type')).toBe('application/feed+json; charset=utf-8')
    const feed = JSON.parse(await res.text())
    expect(feed.version).toBe('https://jsonfeed.org/version/1.1')
  })
})
