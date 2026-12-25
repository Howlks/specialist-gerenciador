// The RSS feed of catalog changes, /feed.xml (docs/specs/operations/catalog-changes-feed.md R9 to R13).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEED_SIZE, changesFeedXml, feedEntries } from '@/features/files/changes-feed'
import { ITEMS } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'

const ROOT = join(__dirname, '..', '..', '..')
const URL = 'https://specialistagent.com.br'
const A = 'a'.repeat(40)
const B = 'b'.repeat(40)
const data = {
  version: 1,
  snapshot: {},
  entries: [
    { date: '2026-12-05', kind: 'added', id: 'fresh', name: 'Fresh & New' },
    { date: '2026-12-05', kind: 'removed', id: 'gone', name: 'Gone' },
    { date: '2026-12-05', kind: 'updated', id: 'sealed', name: 'Sealed', changes: { seal: { from: 'ok', to: 'warning' }, version: { from: A, to: B } } },
    { date: '2026-12-05', kind: 'updated', id: 'renamed', name: 'New <name>', changes: { name: { from: 'Old', to: 'New <name>' } } },
    { date: '2026-12-04', kind: 'stalled', id: 'archived', name: 'Archived', reason: 'archived' },
    { date: '2026-12-04', kind: 'stalled', id: 'stale', name: 'Stale', reason: 'stale' },
  ],
}
const items = (xml: string) => xml.split('<item>').slice(1)

describe('the channel (R9)', () => {
  it('RSS 2.0 with the title, the Explore link, the self link, pt-BR and the newest entry date', () => {
    const xml = changesFeedXml(URL + '/', 'Specialist Agent', data)
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">')).toBe(true)
    expect(xml).toContain('<title>Specialist Agent · Mudanças no catálogo</title>')
    expect(xml).toContain(`<link>${URL}/explore</link>`)
    expect(xml).toContain(`<atom:link href="${URL}/feed.xml" rel="self" type="application/rss+xml"/>`)
    expect(xml).toContain('<language>pt-BR</language>')
    expect(xml).toContain('<pubDate>Sat, 05 Dec 2026 12:00:00 GMT</pubDate>\n  <lastBuildDate>Sat, 05 Dec 2026 12:00:00 GMT</lastBuildDate>')
    expect(changesFeedXml(URL, 'Specialist Agent', data)).toBe(xml)
  })

  it('an empty list gives a channel with no item and no date', () => {
    const xml = changesFeedXml(URL, 'SA', { version: 1, snapshot: {}, entries: [] })
    expect(items(xml)).toHaveLength(0)
    expect(xml).not.toContain('pubDate')
    expect(changesFeedXml(URL, 'SA', null)).toBe(xml)
  })
})

describe('the items (R10, R11, R13)', () => {
  it('one item per entry, with the link, guid, date, category and description of each kind', () => {
    const list = items(changesFeedXml(URL, 'SA', data))
    expect(list).toHaveLength(6)
    expect(list[0]).toContain('<title>Fresh &amp; New: entrou no catálogo · added to the catalog</title>')
    expect(list[0]).toContain(`<link>${URL}/items/fresh</link>`)
    expect(list[0]).toContain('<guid isPermaLink="false">2026-12-05:added:fresh</guid>')
    expect(list[0]).toContain('<pubDate>Sat, 05 Dec 2026 12:00:00 GMT</pubDate>')
    expect(list[0]).toContain('<category>added</category>')
    // A removed item has no page: the link goes to Explore.
    expect(list[1]).toContain(`<link>${URL}/explore</link>`)
    expect(list[1]).toContain('Gone saiu do catálogo. Gone was removed from the catalog.')
    // The seal with the site's names and the version as 7 characters.
    expect(list[2]).toContain('Sealed mudou: selo de Analisado para Revise antes; versão analisada de aaaaaaa para bbbbbbb. Sealed changed: seal from Analyzed to Review first; analyzed version from aaaaaaa to bbbbbbb.')
    expect(list[2]).toContain(`<guid isPermaLink="false">2026-12-05:updated:sealed:seal=warning:version=${B}</guid>`)
    expect(list[3]).toContain('<title>New &lt;name&gt;: mudou · changed</title>')
    expect(list[3]).toContain('nome de Old para New &lt;name&gt;')
    expect(list[4]).toContain('<title>Archived: projeto arquivado · project archived</title>')
    expect(list[4]).toContain('<guid isPermaLink="false">2026-12-04:stalled:archived:archived</guid>')
    expect(list[5]).toContain('<title>Stale: sem atualização há mais de um ano · no update in over a year</title>')
    expect(list[5]).toContain('<pubDate>Fri, 04 Dec 2026 12:00:00 GMT</pubDate>')
  })

  it('names the code not read as the cards do, alone or next to the level', () => {
    const xml = changesFeedXml('https://x.example', 'SA', { entries: [{ date: '2026-12-06', kind: 'updated', id: 'unread', name: 'Unread', changes: { seal: { from: 'risk+not-analyzed', to: 'not-analyzed' } } }] })
    expect(xml).toContain('selo de Risco e Código não lido para Código não lido. Unread changed: seal from Risk and Code not read to Code not read.')
  })

  it('only the 50 newest', () => {
    const many = { entries: Array.from({ length: 80 }, (_, n) => ({ date: '2026-12-05', kind: 'added', id: `item-${n}`, name: `Item ${n}` })) }
    const list = items(changesFeedXml(URL, 'SA', many))
    expect(list).toHaveLength(FEED_SIZE)
    expect(list[0]).toContain('/items/item-0<')
    expect(list.at(-1)).toContain(`/items/item-${FEED_SIZE - 1}<`)
  })

  it('skips an unknown kind, an id outside the item format and a bad date', () => {
    const raw = {
      entries: [
        { date: '2026-12-05', kind: 'hacked', id: 'x', name: 'x' },
        { date: '2026-12-05', kind: 'added', id: '../../etc', name: 'x' },
        { date: '05/12/2026', kind: 'added', id: 'x', name: 'x' },
        null,
        { date: '2026-12-05', kind: 'added', id: 'ok-one', name: 'Ok' },
      ],
    }
    expect(feedEntries(raw).map((e) => e.id)).toEqual(['ok-one'])
  })

  it('an older entry of an item that left the catalog links to Explore, not to its gone page', () => {
    const list = items(changesFeedXml(URL, 'SA', data, ['fresh', 'renamed', 'stale']))
    expect(list[0]).toContain(`<link>${URL}/items/fresh</link>`)
    expect(list[2]).toContain(`<link>${URL}/explore</link>`)
    expect(list[3]).toContain(`<link>${URL}/items/renamed</link>`)
    expect(list[4]).toContain(`<link>${URL}/explore</link>`)
    expect(list[5]).toContain(`<link>${URL}/items/stale</link>`)
  })

  it('without brand.url the links are paths', () => {
    const xml = changesFeedXml('', 'SA', data)
    expect(xml).toContain('<link>/items/fresh</link>')
    expect(xml).toContain('<link>/explore</link>')
    expect(xml).toContain('<atom:link href="/feed.xml"')
  })

  it('no text says safe', () => {
    expect(changesFeedXml(URL, 'SA', data)).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
  })
})

describe('the route and the head link (R9, R12)', () => {
  it('/feed.xml serves the builder output for data/changes.json', async () => {
    const { GET } = await import('@/app/feed.xml/route')
    const res = GET()
    expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    const { brand } = publicConfig()
    const changes = JSON.parse(readFileSync(join(ROOT, 'data/changes.json'), 'utf8'))
    expect(await res.text()).toBe(changesFeedXml(brand.url, brand.name, changes, ITEMS.map((item) => item.id)))
  })

  it('every page of the (site) group links the feed in its head', () => {
    const layout = readFileSync(join(__dirname, '..', 'src', 'features', 'layout', 'SiteRoot.tsx'), 'utf8')
    const head = layout.slice(layout.indexOf('<head>'), layout.indexOf('</head>'))
    expect(head).toMatch(/<link rel="alternate" type="application\/rss\+xml" title=\{.+\} href="\/feed\.xml" \/>/)
  })
})
