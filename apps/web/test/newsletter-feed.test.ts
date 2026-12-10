// The RSS feed of the published newsletters, /newsletter.xml (docs/specs/site/newsletter.md R10, R11). Every issue
// here is made up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NewsletterIssue } from '@specialist-agent/core/newsletter'
import { NEWSLETTER_FEED_SIZE, newsletterFeedXml } from '@/features/files/newsletter-feed'
import { weekFriday } from '@/lib/newsletter'

const SITE = 'https://site.example'
const text = (week: string, title: string, titleEn = ''): NewsletterIssue => ({ week, title, titleEn, blocks: [{ type: 'paragraph', content: [{ text: 'Texto.' }] }] })
const W51 = text('2026-W51', 'A mais nova', 'The newest')
const W50: NewsletterIssue = {
  week: '2026-W50',
  title: 'Selos & "aspas" <da> semana',
  titleEn: '',
  blocks: [
    { type: 'heading', level: 2, content: [{ text: 'Segurança' }] },
    {
      type: 'paragraph',
      content: [
        { text: 'Veja ' },
        { text: 'Cache Tax', href: `${SITE}/items/cache-tax?lang=pt#top` },
        { text: ' e ' },
        { text: 'o repositório', href: 'https://github.com/a/b?x=1&y="2"' },
        { text: ': ' },
        { text: 'ofuscado', code: true },
        { text: ' <b>não é HTML</b> & "aspas" d\'água' },
      ],
    },
    { type: 'heading', level: 3, content: [{ text: 'Detalhe' }] },
    { type: 'list', ordered: false, items: [[{ text: 'um' }], [{ text: 'dois ' }, { text: '<img src=x onerror="a&b">', code: true }]] },
    { type: 'list', ordered: true, start: 3, items: [[{ text: 'três' }], [{ text: 'quatro' }]] },
    { type: 'list', ordered: true, items: [[{ text: 'primeiro' }], [{ text: 'barra a mais', href: `${SITE}//evil.example/x?a=1#b` }]] },
    {
      type: 'paragraph',
      content: [{ text: 'golpe', href: 'javascript:alert(1)' }, { text: ' e ' }, { text: 'sem cadeado', href: 'http://site.example/x' }, { text: ' e ' }, { text: 'npx y', code: true, href: 'https://github.com/a/c' }],
    },
  ],
}
const W49 = text('2026-W49', 'Só em português')
const ISSUES = [W51, W50, W49]

const data = vi.hoisted(() => ({ issues: [] as unknown[] }))
vi.mock('@/lib/newsletter.server', () => ({
  get NEWSLETTERS() {
    return data.issues
  },
}))
vi.mock('@/lib/data.server', async () => {
  const { buildPublicConfig } = await import('@/lib/config')
  return { publicConfig: () => buildPublicConfig({ marca: { nome: 'SA', url: 'https://site.example' } }) }
})

const items = (xml: string) => xml.split('<item>').slice(1)
const description = (item: string) => /<description>([\s\S]*?)<\/description>/.exec(item)?.[1] ?? ''
/** What a feed reader gets after it reads the XML: the entities of the file as the characters they stand for. */
const read = (xml: string) => xml.replace(/&(lt|gt|quot|#39|amp);/g, (_, name: string) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' })[name] ?? '')

afterEach(() => {
  data.issues = []
})

describe('the channel (R10)', () => {
  it('RSS 2.0 with the title, the address of the list, its own address, both languages, pt-BR and the date of the newest item', () => {
    const xml = newsletterFeedXml(SITE + '/', 'S & A', ISSUES)
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n <channel>\n')).toBe(true)
    expect(xml.endsWith(' </channel>\n</rss>\n')).toBe(true)
    expect(xml).toContain('<title>S &amp; A · Newsletter</title>')
    expect(xml).toContain(`<link>${SITE}/newsletter</link>`)
    expect(xml).toContain(`<atom:link href="${SITE}/newsletter.xml" rel="self" type="application/rss+xml"/>`)
    expect(xml).toContain('<description>O que mudou no catálogo a cada semana: selos de segurança, o que entrou ou saiu e os projetos que mais cresceram. What changed in the catalog each week: security seals, what came in or left and the projects that grew the most. The issues are written in Portuguese.</description>')
    expect(xml).toContain('<language>pt-BR</language>')
    expect(xml).toContain('<pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate>\n  <lastBuildDate>Fri, 18 Dec 2026 12:00:00 GMT</lastBuildDate>\n  <item>')
    // The same data gives the same file.
    expect(newsletterFeedXml(SITE, 'S & A', ISSUES)).toBe(xml)
  })

  it('with no issue the file has the channel, no item and no date', () => {
    const xml = newsletterFeedXml(SITE, 'SA', [])
    expect(xml).toContain('<title>SA · Newsletter</title>')
    expect(items(xml)).toHaveLength(0)
    expect(xml).not.toContain('pubDate')
    expect(xml).not.toContain('lastBuildDate')
  })

  it('only the 20 newest, in the order given', () => {
    const many = Array.from({ length: 25 }, (_, n) => text(`2026-W${String(25 - n).padStart(2, '0')}`, `Semana ${25 - n}`))
    const list = items(newsletterFeedXml(SITE, 'SA', many))
    expect(NEWSLETTER_FEED_SIZE).toBe(20)
    expect(list).toHaveLength(20)
    expect(list[0]).toContain('<guid isPermaLink="false">newsletter:2026-W25</guid>')
    expect(list[19]).toContain('<guid isPermaLink="false">newsletter:2026-W06</guid>')
  })

  it('without marca.url the addresses of the site are paths, and a link of the body stays whole', () => {
    const xml = newsletterFeedXml('', 'SA', ISSUES)
    expect(xml).toContain('<link>/newsletter</link>')
    expect(xml).toContain('<atom:link href="/newsletter.xml" rel="self"')
    expect(xml).toContain('<link>/newsletter/2026-W51</link>')
    expect(read(description(items(xml)[1]))).toContain(`<a href="${SITE}/items/cache-tax?lang=pt#top">Cache Tax</a>`)
    expect(read(description(items(xml)[1]))).toContain(`<a href="${SITE}//evil.example/x?a=1#b">barra a mais</a>`)
  })
})

describe('an item (R11)', () => {
  const list = items(newsletterFeedXml(SITE, 'SA', ISSUES))

  it('has the title of the issue, the address of its page, an id that is not an address and the Friday of its week', () => {
    expect(list).toHaveLength(3)
    expect(list[0]).toContain('   <title>A mais nova</title>\n')
    expect(list[0]).not.toContain('The newest')
    expect(list[0]).toContain(`   <link>${SITE}/newsletter/2026-W51</link>\n`)
    expect(list[0]).toContain('   <guid isPermaLink="false">newsletter:2026-W51</guid>\n')
    expect(list[0]).toContain('   <pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate>\n')
    expect(list[0]).toContain('   <description>&lt;p&gt;Texto.&lt;/p&gt;</description>\n  </item>')
    expect(list[1]).toContain('<title>Selos &amp; &quot;aspas&quot; &lt;da&gt; semana</title>')
    expect(list[1]).toContain('<pubDate>Fri, 11 Dec 2026 12:00:00 GMT</pubDate>')
    expect(list[2]).toContain('<pubDate>Fri, 04 Dec 2026 12:00:00 GMT</pubDate>')
  })

  it('the description is the body as HTML: each block as its element, a link with its full address', () => {
    expect(read(description(list[1]))).toBe(
      [
        '<h2>Segurança</h2>',
        `<p>Veja <a href="${SITE}/items/cache-tax?lang=pt#top">Cache Tax</a> e <a href="https://github.com/a/b?x=1&amp;y=&quot;2&quot;">o repositório</a>: <code>ofuscado</code> &lt;b&gt;não é HTML&lt;/b&gt; &amp; &quot;aspas&quot; d&#39;água</p>`,
        '<h3>Detalhe</h3>',
        '<ul><li>um</li><li>dois <code>&lt;img src=x onerror=&quot;a&amp;b&quot;&gt;</code></li></ul>',
        '<ol start="3"><li>três</li><li>quatro</li></ol>',
        // A link to this site goes where the page of the issue takes it: one slash at the start of the path.
        `<ol><li>primeiro</li><li><a href="${SITE}/evil.example/x?a=1#b">barra a mais</a></li></ol>`,
        '<p>golpe e sem cadeado e <a href="https://github.com/a/c"><code>npx y</code></a></p>',
      ].join('\n'),
    )
  })

  it('every text is escaped twice, once for the HTML and once for the file: a typed tag never becomes one', () => {
    const raw = description(list[1])
    expect(raw).not.toContain('<')
    expect(raw).toContain('&amp;lt;b&amp;gt;não é HTML&amp;lt;/b&amp;gt;')
    // An address that is not https shows its text, with no link.
    expect(read(raw)).not.toContain('javascript:')
    expect(read(raw)).not.toContain('http://site.example')
  })

  it('a site that lives under a folder: a link to it keeps its path once', () => {
    const under = `${SITE}/base`
    const issue: NewsletterIssue = { week: '2026-W50', title: 'T', titleEn: '', blocks: [{ type: 'paragraph', content: [{ text: 'item', href: `${under}/items/x` }] }] }
    const xml = newsletterFeedXml(`${under}/`, 'SA', [issue])
    expect(read(description(items(xml)[0]))).toBe(`<p><a href="${under}/items/x">item</a></p>`)
    expect(xml).toContain(`<link>${under}/newsletter/2026-W50</link>`)
  })

  it('a character XML refuses is left out, so a reader can still read the file; the others stay', () => {
    // Pasted from a terminal or a PDF: control characters, the two last code points of the plane, half of a pair.
    const refused = [0, 1, 8, 0xb, 0xc, 0x1b, 0x1f, 0xfffe, 0xffff, 0xd800].map((code) => String.fromCharCode(code)).join('')
    const kept = `tab${String.fromCharCode(9)}e ${String.fromCodePoint(0x1f600)}`
    const dirty = (word: string) => `${word}${refused}${kept}`
    const issue: NewsletterIssue = {
      week: '2026-W50',
      title: dirty('título'),
      titleEn: '',
      blocks: [{ type: 'paragraph', content: [{ text: dirty('texto') }, { text: dirty('código'), code: true }, { text: dirty('link'), href: 'https://github.com/a/b' }] }],
    }
    const xml = newsletterFeedXml(SITE, 'SA', [issue])
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(doc.querySelector('item > title')?.textContent).toBe(`título${kept}`)
    expect(doc.querySelector('item > description')?.textContent).toBe(`<p>texto${kept}<code>código${kept}</code><a href="https://github.com/a/b">link${kept}</a></p>`)
  })

  it('the file is read as XML: the channel, and one item per issue with its five parts', () => {
    const doc = new DOMParser().parseFromString(newsletterFeedXml(SITE, 'SA', ISSUES), 'application/xml')
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(doc.querySelectorAll('channel > item')).toHaveLength(3)
    for (const item of doc.querySelectorAll('item')) expect([...item.children].map((part) => part.tagName)).toEqual(['title', 'link', 'guid', 'pubDate', 'description'])
    expect(doc.querySelector('channel > title')?.textContent).toBe('SA · Newsletter')
    expect(doc.querySelectorAll('item > title')[1].textContent).toBe('Selos & "aspas" <da> semana')
  })

  it('a heading level and a list start that the data build never writes do not reach the file as typed', () => {
    const issue = {
      week: '2026-W50',
      title: 'T',
      titleEn: '',
      blocks: [
        { type: 'heading', level: '2><script>x</script', content: [{ text: 'a' }] },
        { type: 'list', ordered: true, start: '3" onclick="x', items: [[{ text: 'b' }]] },
        { type: 'list', ordered: true, start: 2.5, items: [[{ text: 'c' }]] },
      ],
    } as unknown as NewsletterIssue
    expect(read(description(items(newsletterFeedXml(SITE, 'SA', [issue]))[0]))).toBe('<h2>a</h2>\n<ol><li>b</li></ol>\n<ol><li>c</li></ol>')
  })

  it('an issue whose week cannot be read is left out', () => {
    const list = items(newsletterFeedXml(SITE, 'SA', [text('2026-W54', 'Semana que não existe'), text('../x', 'Outro'), W49]))
    expect(list).toHaveLength(1)
    expect(list[0]).toContain('newsletter:2026-W49')
  })

  it('weekFriday: the Friday of an ISO week, at both ends of a year', () => {
    expect(weekFriday('2026-W50')).toBe('2026-12-11')
    expect(weekFriday('2026-W01')).toBe('2026-01-02')
    expect(weekFriday('2025-W01')).toBe('2025-01-03')
    expect(weekFriday('2020-W53')).toBe('2021-01-01')
    // Week 1 is the week of January 4: 2027 starts on a Friday, which still belongs to week 53 of 2026.
    expect(weekFriday('2027-W01')).toBe('2027-01-08')
    expect(weekFriday('2026-W53')).toBe('2027-01-01')
    expect(weekFriday('2026-W54')).toBeNull()
    expect(weekFriday('2026-50')).toBeNull()
    expect(weekFriday('')).toBeNull()
  })
})

describe('the file route (R10)', () => {
  it('/newsletter.xml serves the feed of the published issues, and an empty channel when there is none', async () => {
    const { GET } = await import('@/app/newsletter.xml/route')
    const empty = GET()
    expect(empty.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8')
    expect(await empty.text()).toBe(newsletterFeedXml(SITE, 'SA', []))
    data.issues = ISSUES
    const xml = await GET().text()
    expect(xml).toBe(newsletterFeedXml(SITE, 'SA', ISSUES))
    expect(items(xml)).toHaveLength(3)
  })
})
