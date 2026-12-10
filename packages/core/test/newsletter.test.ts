// The weekly newsletter files: the header, the blocks of the body and the published issues the data build keeps
// (operations/weekly-newsletter.md R2, R9 to R11). Every file here is made up.
import { describe, expect, it } from 'vitest'
import { NEWSLETTER_WEEK_RE, newsletterBlocks, newsletterInline, newsletterIssues, readNewsletter } from '../src/newsletter.ts'

const file = (header: string, body = '## Segurança\n\nNada mudou.\n') => `---\n${header}\n---\n\n${body}`
const HEADER = 'week: 2026-W50\ntitle: Selos da semana\ntitleEn: Seals of the week'

describe('readNewsletter (R2, R7, R11)', () => {
  it('reads the four keys and the body after the header', () => {
    expect(readNewsletter(file(`${HEADER}\npublished: true`))).toEqual({
      published: true,
      week: '2026-W50',
      title: 'Selos da semana',
      titleEn: 'Seals of the week',
      body: '## Segurança\n\nNada mudou.\n',
    })
  })

  it('reads a file with a BOM, CRLF, blank lines before the header and quoted values', () => {
    const text = `${String.fromCharCode(0xfeff)}\r\n---\r\nweek: "2026-W50"\r\ntitle: 'Selos: o que mudou'\r\ntitleEn:\r\npublished: false\r\n---\r\n\r\nUma linha.\r\nOutra.\r\n`
    expect(readNewsletter(text)).toEqual({ published: false, week: '2026-W50', title: 'Selos: o que mudou', titleEn: '', body: 'Uma linha.\nOutra.\n' })
  })

  it('reads `published` as the draft script does: true or yes is published, false is a draft, the rest is neither', () => {
    const published = (value: string) => readNewsletter(file(`${HEADER}\n${value}`)).published
    for (const yes of ['published: true', 'published: TRUE', 'Published : "true"', "published: 'yes'", 'published: yes   # reviewed']) expect(published(yes), yes).toBe(true)
    for (const no of ['published: false', 'published:false', 'PUBLISHED: False # not yet']) expect(published(no), no).toBe(false)
    for (const neither of ['published:', 'published: no', 'published: 1', 'published: true false', 'publised: true', '']) expect(published(neither), neither).toBe(null)
  })

  it('a title is not cut at a colon or at a hash, and `title` does not read `titleEn`', () => {
    const read = readNewsletter(file('week: 2026-W50\ntitleEn: Seal #3: what changed\npublished: true'))
    expect(read.title).toBe('')
    expect(read.titleEn).toBe('Seal #3: what changed')
  })

  it('a text with no header has no flag and keeps the whole text as the body', () => {
    expect(readNewsletter('## Segurança\n\nNada.\n')).toEqual({ published: null, week: '', title: '', titleEn: '', body: '## Segurança\n\nNada.\n' })
    expect(readNewsletter('---\nweek: 2026-W50\npublished: true\n').published).toBe(null)
    expect(readNewsletter('').published).toBe(null)
  })

  it('the week pattern takes weeks 01 to 53 and nothing else', () => {
    for (const ok of ['2026-W01', '2026-W50', '2026-W53']) expect(NEWSLETTER_WEEK_RE.test(ok), ok).toBe(true)
    for (const bad of ['2026-W00', '2026-W54', '2026-W5', '2026-w50', '26-W50', '2026-W50 ', '2026-50']) expect(NEWSLETTER_WEEK_RE.test(bad), bad).toBe(false)
  })
})

describe('newsletterInline (R2, R10)', () => {
  it('an https link and inline code are the only marks read', () => {
    expect(newsletterInline('Veja [Cache Tax](https://example.com/items/cache-tax): `ofuscado` (risco)')).toEqual([
      { text: 'Veja ' },
      { text: 'Cache Tax', href: 'https://example.com/items/cache-tax' },
      { text: ': ' },
      { text: 'ofuscado', code: true },
      { text: ' (risco)' },
    ])
  })

  it('a backslash before a punctuation mark shows the mark, in the text and in the text of a link', () => {
    expect(newsletterInline('a \\[b\\] \\*c\\* \\\\ \\`d\\` \\<e\\>')).toEqual([{ text: 'a [b] *c* \\ `d` <e>' }])
    expect(newsletterInline('[um \\[dois\\]](https://example.com/x)')).toEqual([{ text: 'um [dois]', href: 'https://example.com/x' }])
    // Before a letter the backslash is a backslash.
    expect(newsletterInline('C:\\temp')).toEqual([{ text: 'C:\\temp' }])
  })

  it('everything else shows as typed: HTML, emphasis, an image, a link that is not https', () => {
    for (const typed of [
      '<b>forte</b> <script>alert(1)</script>',
      '**forte** e _fraco_',
      '![foto](https://example.com/a.png)x',
      '[site](http://example.com)',
      '[golpe](javascript:alert(1))',
      '[relativo](/items/x)',
      '[espaço](https://example.com/a b)',
      '[aspas](https://example.com/"x")',
      '[vazio]()',
      '[](https://example.com)',
      '[sem fim](https://example.com',
      '[sem endereço] (https://example.com)',
      'um ` sozinho',
      '``',
    ]) expect(newsletterInline(typed), typed).toEqual([{ text: typed }])
  })

  it('a bracket inside a link text ends the try, and the link after it is read', () => {
    expect(newsletterInline('[a [b](https://example.com/b)')).toEqual([{ text: '[a ' }, { text: 'b', href: 'https://example.com/b' }])
    expect(newsletterInline('')).toEqual([])
  })
})

describe('newsletterBlocks (R10)', () => {
  it('reads the draft the script writes: headings, a paragraph, a list with links and code, a numbered list', () => {
    const body = [
      '## Segurança',
      '',
      'Selos que mudaram:',
      '',
      '- [Cache Tax](https://example.com/items/cache-tax): de "Revise antes" para "Analisado"',
      '- [Fooocus](https://example.com/items/fooocus): `parado` (atenção)',
      '',
      '## Em alta',
      '',
      '1. [obra/superpowers](https://github.com/obra/superpowers): +20.426 estrelas',
      '2. [a/b](https://github.com/a/b): +1 estrela',
      '',
    ].join('\n')
    expect(newsletterBlocks(body)).toEqual([
      { type: 'heading', level: 2, content: [{ text: 'Segurança' }] },
      { type: 'paragraph', content: [{ text: 'Selos que mudaram:' }] },
      {
        type: 'list',
        ordered: false,
        items: [
          [{ text: 'Cache Tax', href: 'https://example.com/items/cache-tax' }, { text: ': de "Revise antes" para "Analisado"' }],
          [{ text: 'Fooocus', href: 'https://example.com/items/fooocus' }, { text: ': ' }, { text: 'parado', code: true }, { text: ' (atenção)' }],
        ],
      },
      { type: 'heading', level: 2, content: [{ text: 'Em alta' }] },
      {
        type: 'list',
        ordered: true,
        items: [
          [{ text: 'obra/superpowers', href: 'https://github.com/obra/superpowers' }, { text: ': +20.426 estrelas' }],
          [{ text: 'a/b', href: 'https://github.com/a/b' }, { text: ': +1 estrela' }],
        ],
      },
    ])
  })

  it('a heading is level 2 for one or two marks and level 3 for more; seven marks are text', () => {
    const levels = (body: string) => newsletterBlocks(body).map((b) => (b.type === 'heading' ? b.level : b.type))
    expect(levels('# Um\n## Dois\n### Três\n###### Seis\n####### Sete\n#SemEspaço')).toEqual([2, 2, 3, 3, 'paragraph'])
    expect(newsletterBlocks('####### Sete\n#SemEspaço')).toEqual([{ type: 'paragraph', content: [{ text: '####### Sete #SemEspaço' }] }])
  })

  it('lines together are one paragraph, a line after an item continues it, and a list ends a paragraph', () => {
    expect(newsletterBlocks('Uma linha\r\ne outra.\n- item\n  que continua\n* outro\n\nFim.')).toEqual([
      { type: 'paragraph', content: [{ text: 'Uma linha e outra.' }] },
      { type: 'list', ordered: false, items: [[{ text: 'item que continua' }], [{ text: 'outro' }]] },
      { type: 'paragraph', content: [{ text: 'Fim.' }] },
    ])
  })

  it('a numbered item after a bullet starts another list, and a list inside a list comes out flat', () => {
    expect(newsletterBlocks('- a\n  - b\n1. c\n2. d\n3) e')).toEqual([
      { type: 'list', ordered: false, items: [[{ text: 'a' }], [{ text: 'b' }]] },
      { type: 'list', ordered: true, items: [[{ text: 'c' }], [{ text: 'd 3) e' }]] },
    ])
  })

  it('what is not a heading, a list or a paragraph shows as typed', () => {
    expect(newsletterBlocks('<div onclick="x()">oi</div>\n\n> citação\n\n---\n\n-sem espaço\n\n| a | b |')).toEqual([
      { type: 'paragraph', content: [{ text: '<div onclick="x()">oi</div>' }] },
      { type: 'paragraph', content: [{ text: '> citação' }] },
      { type: 'paragraph', content: [{ text: '---' }] },
      { type: 'paragraph', content: [{ text: '-sem espaço' }] },
      { type: 'paragraph', content: [{ text: '| a | b |' }] },
    ])
    expect(newsletterBlocks('')).toEqual([])
    expect(newsletterBlocks('\n \n')).toEqual([])
  })
})

describe('newsletterIssues (R9, R11)', () => {
  const published = (week: string, title = `Semana ${week}`) => ({ name: `${week}.md`, text: file(`week: ${week}\ntitle: ${title}\ntitleEn:\npublished: true`, 'Texto.\n') })
  const drafted = (week: string) => ({ name: `${week}.md`, text: file(`week: ${week}\ntitle:\ntitleEn:\npublished: false`) })

  it('keeps the published files only, newest week first, with their blocks', () => {
    const { issues, problems } = newsletterIssues([published('2026-W50'), drafted('2026-W51'), published('2027-W01'), published('2026-W09')])
    expect(problems).toEqual([])
    expect(issues.map((i) => i.week)).toEqual(['2027-W01', '2026-W50', '2026-W09'])
    expect(issues[1]).toEqual({ week: '2026-W50', title: 'Semana 2026-W50', titleEn: '', blocks: [{ type: 'paragraph', content: [{ text: 'Texto.' }] }] })
    expect(newsletterIssues([])).toEqual({ issues: [], problems: [] })
  })

  it('names the file and the reason of each thing that stops the build, and keeps none of those files', () => {
    const { issues, problems } = newsletterIssues([
      { name: 'notes.md', text: file(`${HEADER}\npublished: false`) },
      { name: '2026-W54.md', text: file('week: 2026-W54\ntitle: x\npublished: true') },
      { name: '2026-W40.md', text: 'No header here.\n' },
      { name: '2026-W41.md', text: file('week: 2026-W41\ntitle: x\npublished: maybe') },
      { name: '2026-W42.md', text: file('week: 2026-W43\ntitle: x\npublished: true') },
      { name: '2026-W44.md', text: file('week: 2026-W45\ntitle:\npublished: false') },
      { name: '2026-W46.md', text: file('week: 2026-W46\ntitle:\ntitleEn: Only English\npublished: true') },
      published('2026-W47'),
    ])
    expect(problems).toEqual([
      'notes.md: the file name is not an ISO week, as in 2026-W50.md',
      '2026-W54.md: the file name is not an ISO week, as in 2026-W50.md',
      '2026-W40.md: no header that says `published: true` or `published: false`',
      '2026-W41.md: no header that says `published: true` or `published: false`',
      '2026-W42.md: the header says `week: 2026-W43`',
      '2026-W44.md: the header says `week: 2026-W45`',
      '2026-W46.md: `published: true` with an empty `title`',
    ])
    expect(issues.map((i) => i.week)).toEqual(['2026-W47'])
  })

  it('a link the caller says is gone loses its address and keeps its text, in a paragraph and in a list', () => {
    const body = 'Veja [Fica](https://example.com/items/fica) e [Saiu](https://example.com/items/saiu).\n\n- [Saiu](https://example.com/items/saiu): `parado`\n'
    const { issues } = newsletterIssues([{ name: '2026-W50.md', text: file(`${HEADER}\npublished: true`, body) }], (href) => href.endsWith('/saiu'))
    expect(issues[0].blocks).toEqual([
      { type: 'paragraph', content: [{ text: 'Veja ' }, { text: 'Fica', href: 'https://example.com/items/fica' }, { text: ' e ' }, { text: 'Saiu' }, { text: '.' }] },
      { type: 'list', ordered: false, items: [[{ text: 'Saiu' }, { text: ': ' }, { text: 'parado', code: true }]] },
    ])
  })
})
