// The weekly newsletter files: the header, the blocks of the body and the published issues the data build keeps
// (operations/weekly-newsletter.md R2, R9 to R11, R14). Every file here is made up.
import { describe, expect, it } from 'vitest'
import { NEWSLETTER_WEEK_RE, newsletterBlocks, newsletterInline, newsletterIssues, newsletterWithCommit, newsletterWithRobot, readNewsletter } from '../src/newsletter.ts'

const file = (header: string, body = '## Segurança\n\nNada mudou.\n') => `---\n${header}\n---\n\n${body}`
const HEADER = 'week: 2026-W50\ntitle: Selos da semana\ntitleEn: Seals of the week'
// A character by its code: an invisible one is never typed in this file.
const char = (code: number) => String.fromCharCode(code)
const NO_HEADER = 'no header: a `---` line, the keys and a `---` line'
const NO_FLAG = 'the header has no `published: true` or `published: false`'
const unread = (body: string, problem: string) => ({ published: null, week: '', title: '', titleEn: '', commit: '', robot: '', body, problem })

describe('readNewsletter (R2, R7, R11)', () => {
  it('reads the four keys and the body after the header', () => {
    expect(readNewsletter(file(`${HEADER}\npublished: true`))).toEqual({
      published: true,
      week: '2026-W50',
      title: 'Selos da semana',
      titleEn: 'Seals of the week',
      commit: '',
      robot: '',
      body: '## Segurança\n\nNada mudou.\n',
      problem: null,
    })
  })

  it('reads a file with a BOM, CRLF, blank lines before the header and quoted values', () => {
    const text = `${char(0xfeff)}\r\n---\r\nweek: "2026-W50"\r\ntitle: 'Selos: o que mudou'\r\ntitleEn:\r\npublished: false\r\n---\r\n\r\nUma linha.\r\nOutra.\r\n`
    expect(readNewsletter(text)).toEqual({ published: false, week: '2026-W50', title: 'Selos: o que mudou', titleEn: '', commit: '', robot: '', body: 'Uma linha.\nOutra.\n', problem: null })
  })

  it('reads `published` as the draft script does: true or yes is published, false is a draft, the rest is neither', () => {
    const read = (value: string) => readNewsletter(file(`${HEADER}\n${value}`))
    for (const yes of ['published: true', 'published: TRUE', 'Published : "true"', "published: 'yes'", 'published: yes   # reviewed']) expect(read(yes), yes).toMatchObject({ published: true, problem: null })
    for (const no of ['published: false', 'published:false', 'PUBLISHED: False # not yet']) expect(read(no), no).toMatchObject({ published: false, problem: null })
    for (const neither of ['published:', 'published: no', 'published: 1', 'published: true false', '']) expect(read(neither), neither).toMatchObject({ published: null, problem: NO_FLAG })
  })

  it('a title is not cut at a colon or at a hash, and `title` does not read `titleEn`', () => {
    const read = readNewsletter(file('week: 2026-W50\ntitleEn: Seal #3: what changed\npublished: true'))
    expect(read.title).toBe('')
    expect(read.titleEn).toBe('Seal #3: what changed')
    // One pair of quotes around all of the value goes away; a lone quote stays.
    expect(readNewsletter(file('week: 2026-W50\ntitle: ""\ntitleEn: "\npublished: true'))).toMatchObject({ title: '', titleEn: '"' })
  })

  it('the keys are read in any letter case, and a header closed on the last line of the file is a header', () => {
    expect(readNewsletter(file('WEEK: 2026-W50\nTitle: A\nTITLEEN: B\nPublished: TRUE'))).toMatchObject({ published: true, week: '2026-W50', title: 'A', titleEn: 'B', problem: null })
    expect(readNewsletter('---\nweek: 2026-W50\ntitle: A\ntitleEn:\npublished: false\n---')).toEqual({ published: false, week: '2026-W50', title: 'A', titleEn: '', commit: '', robot: '', body: '', problem: null })
  })

  it('reads the `commit` line the draft script writes, a fifth key a header may have (R14)', () => {
    const id = '0123456789abcdef0123456789abcdef01234567'
    expect(readNewsletter(file(`${HEADER}\npublished: false\ncommit: ${id}`))).toMatchObject({ published: false, title: 'Selos da semana', commit: id, problem: null })
    expect(readNewsletter(file(`${HEADER}\nCOMMIT : "${id}"\npublished: true`))).toMatchObject({ published: true, commit: id, problem: null })
    // An empty line names no commit; the key twice is a header that is not read.
    expect(readNewsletter(file(`${HEADER}\npublished: true\ncommit:`))).toMatchObject({ published: true, commit: '', problem: null })
    expect(readNewsletter(file(`${HEADER}\ncommit: ${id}\npublished: true\ncommit: ${id}`))).toMatchObject({ published: null, commit: '', problem: 'the header has `commit` twice' })
  })

  it('writes the `commit` line as the last one of the header, replaces it and takes it away (R14)', () => {
    const id = 'a'.repeat(40)
    const draft = file(`${HEADER}\npublished: false`)
    const named = file(`${HEADER}\npublished: false\ncommit: ${id}`)
    expect(newsletterWithCommit(draft, id)).toBe(named)
    expect(newsletterWithCommit(named, id)).toBe(named)
    // The line is found wherever it is and however its key is typed; the other lines keep their order.
    expect(newsletterWithCommit(file(`  COMMIT : ${'b'.repeat(40)}\n${HEADER}\npublished: false`), id)).toBe(named)
    expect(newsletterWithCommit(named, '')).toBe(draft)
    expect(newsletterWithCommit(draft, '')).toBe(draft)
    // Only the header: the same words in the body stay. What it writes is read back.
    expect(newsletterWithCommit(file(`${HEADER}\npublished: false`, `commit: ${id}\n`), id)).toBe(file(`${HEADER}\npublished: false\ncommit: ${id}`, `commit: ${id}\n`))
    expect(readNewsletter(newsletterWithCommit(draft, id))).toMatchObject({ published: false, commit: id, problem: null })
    // The mark of the script is a line of its own, after it (R7).
    expect(newsletterWithRobot(named, 'abc')).toBe(file(`${HEADER}\npublished: false\ncommit: ${id}\nrobot: abc`))
    expect(readNewsletter(newsletterWithRobot(named, 'abc'))).toMatchObject({ commit: id, robot: 'abc', problem: null })
    expect(newsletterWithRobot(newsletterWithRobot(named, 'abc'), '')).toBe(named)
    // A text with no header comes back as it is.
    for (const text of ['', 'Texto.\n', `commit: ${id}\n`, '---\nweek: 2026-W50\n']) expect(newsletterWithCommit(text, id)).toBe(text)
  })

  it('a text with no header has no flag and keeps the whole text as the body', () => {
    expect(readNewsletter('## Segurança\n\nNada.\n')).toEqual(unread('## Segurança\n\nNada.\n', NO_HEADER))
    expect(readNewsletter('---\nweek: 2026-W50\npublished: true\n')).toMatchObject({ published: null, problem: NO_HEADER })
    expect(readNewsletter('')).toEqual(unread('', NO_HEADER))
    // The BOM is not part of the body either.
    expect(readNewsletter(`${char(0xfeff)}Texto.\n`).body).toBe('Texto.\n')
    // Line ends of a bare CR are not the line ends of a header.
    expect(readNewsletter('---\rweek: 2026-W50\rpublished: true\r---\r')).toMatchObject({ published: null, problem: NO_HEADER })
  })

  it('a header with a line that is not one of its keys, or with a key twice, is not read', () => {
    const not = (line: string) => `the header has a line that is not \`week\`, \`title\`, \`titleEn\`, \`published\`, \`commit\` or \`robot\`: "${line}"`
    expect(readNewsletter(file(`${HEADER}\nauthor: me\npublished: true`))).toEqual(unread('## Segurança\n\nNada mudou.\n', not('author: me')))
    expect(readNewsletter(file(`${HEADER}\npublised: true`)).problem).toBe(not('publised: true'))
    expect(readNewsletter(file(`${HEADER}\n# a note\npublished: true`)).problem).toBe(not('# a note'))
    expect(readNewsletter(file(`${HEADER}\n  da semana\npublished: true`)).problem).toBe(not('da semana'))
    // Only the first 40 characters of the line are shown.
    expect(readNewsletter(file(`${HEADER}\nauthor: someone who writes a very long line here`)).problem).toBe(not('author: someone who writes a very long l'))
    expect(readNewsletter(file(`${HEADER}\ntitle: Outra\npublished: true`))).toMatchObject({ published: null, title: '', problem: 'the header has `title` twice' })
    expect(readNewsletter(file(`${HEADER}\npublished: false\nPublished: true`))).toMatchObject({ published: null, problem: 'the header has `published` twice' })
  })

  it('a mistyped closing line does not close the header: the text under it is never read as the header of a draft', () => {
    const start = '---\nweek: 2026-W50\ntitle: A\npublished: true\n----\n\nTexto.\n'
    expect(readNewsletter(start)).toMatchObject({ published: null, problem: NO_HEADER })
    // With a rule line further down, the header would run up to it: the line that is not a key stops the reading.
    expect(readNewsletter(`${start}\n---\n\nMais.\n`)).toMatchObject({ published: null, problem: 'the header has a line that is not `week`, `title`, `titleEn`, `published`, `commit` or `robot`: "----"' })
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
    expect(newsletterInline('\\{a\\|b\\} \\~c \\!d \\#e')).toEqual([{ text: '{a|b} ~c !d #e' }])
    expect(newsletterInline('[um \\[dois\\]](https://example.com/x)')).toEqual([{ text: 'um [dois]', href: 'https://example.com/x' }])
    // Before a letter the backslash is a backslash, and so is the last character of a line.
    expect(newsletterInline('C:\\temp\\')).toEqual([{ text: 'C:\\temp\\' }])
  })

  it('everything else shows as typed: HTML, emphasis, an image, a run of backticks, a link that is not https', () => {
    for (const typed of [
      '<b>forte</b> <script>alert(1)</script>',
      '**forte** e _fraco_',
      '![foto](https://example.com/a.png)x',
      '![foto](https://example.com/a_(b).png)x',
      '[site](http://example.com)',
      '[golpe](javascript:alert(1))',
      '[relativo](/items/x)',
      '[espaço](https://example.com/a b)',
      '[aspas](https://example.com/"x")',
      "[aspa](https://example.com/'x')",
      '[tag](https://example.com/<b>)',
      '[barra](https://example.com/a\\b)',
      '[vazio]()',
      '[](https://example.com)',
      '[ ](https://example.com)',
      '[sem fim](https://example.com',
      '[sem fim](https://example.com/a(b)',
      '[sem endereço] (https://example.com)',
      '[host](https://[bad/x)',
      '[porta](https://example.com:99999/)',
      'um ` sozinho',
      '``',
      '```',
      '```js',
      '`` a ` b ``',
    ]) expect(newsletterInline(typed), typed).toEqual([{ text: typed }])
  })

  it('an address with a user name, a password or a character nobody sees is not a link', () => {
    for (const typed of [
      '[x](https://user:pass@example.com/x)',
      '[x](https://user@example.com/x)',
      '[x](https://:pass@example.com/x)',
      '[x](https://specialistagent.com.br@evil.example/items/x)',
      // A zero-width space, a no-break space, a right-to-left override, a line separator, a tab and a delete.
      ...[0x200b, 0xa0, 0x202e, 0x2028, 0x09, 0x7f].map((code) => `[x](https://example.com/a${char(code)}b)`),
    ]) expect(newsletterInline(typed), JSON.stringify(typed)).toEqual([{ text: typed }])
    // A backtick in the address: no link, and the code between the two backticks is still code.
    expect(newsletterInline('[x](https://example.com/`a`)')).toEqual([{ text: '[x](https://example.com/' }, { text: 'a', code: true }, { text: ')' }])
  })

  it('an address goes up to the parenthesis that closes it, so a pair of its own stays in it', () => {
    const wiki = 'https://en.wikipedia.org/wiki/Claude_(language_model)'
    expect(newsletterInline(`[Claude](${wiki})`)).toEqual([{ text: 'Claude', href: wiki }])
    expect(newsletterInline('([Claude](https://example.com/a))')).toEqual([{ text: '(' }, { text: 'Claude', href: 'https://example.com/a' }, { text: ')' }])
    expect(newsletterInline('[x](https://example.com/a)b)')).toEqual([{ text: 'x', href: 'https://example.com/a' }, { text: 'b)' }])
    expect(newsletterInline('[x](https://example.com/a_((b)_c))!')).toEqual([{ text: 'x', href: 'https://example.com/a_((b)_c)' }, { text: '!' }])
  })

  it('one backtick pairs with the next one that stands alone', () => {
    expect(newsletterInline('`a` e `b`')).toEqual([{ text: 'a', code: true }, { text: ' e ' }, { text: 'b', code: true }])
    expect(newsletterInline('`a`` b`')).toEqual([{ text: 'a`` b', code: true }])
    expect(newsletterInline('`<b>` \\`')).toEqual([{ text: '<b>', code: true }, { text: ' `' }])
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

  it('a heading ends the paragraph or the list before it, with no blank line between them', () => {
    expect(newsletterBlocks('Texto\n## Título\n- item\n### Outro')).toEqual([
      { type: 'paragraph', content: [{ text: 'Texto' }] },
      { type: 'heading', level: 2, content: [{ text: 'Título' }] },
      { type: 'list', ordered: false, items: [[{ text: 'item' }]] },
      { type: 'heading', level: 3, content: [{ text: 'Outro' }] },
    ])
  })

  it('lines together are one paragraph, a line after an item continues it, and a list ends a paragraph', () => {
    expect(newsletterBlocks('Uma linha\r\ne outra.\n- item\n  que continua\n* outro\n\nFim.')).toEqual([
      { type: 'paragraph', content: [{ text: 'Uma linha e outra.' }] },
      { type: 'list', ordered: false, items: [[{ text: 'item que continua' }], [{ text: 'outro' }]] },
      { type: 'paragraph', content: [{ text: 'Fim.' }] },
    ])
    // A bare CR is a line end too.
    expect(newsletterBlocks('Um\rDois\r\rTrês')).toEqual([
      { type: 'paragraph', content: [{ text: 'Um Dois' }] },
      { type: 'paragraph', content: [{ text: 'Três' }] },
    ])
  })

  it('a numbered item after a bullet starts another list, and a list inside a list comes out flat', () => {
    expect(newsletterBlocks('- a\n  - b\n1. c\n2. d\n3) e')).toEqual([
      { type: 'list', ordered: false, items: [[{ text: 'a' }], [{ text: 'b' }]] },
      { type: 'list', ordered: true, items: [[{ text: 'c' }], [{ text: 'd 3) e' }]] },
    ])
  })

  it('a numbered list keeps the number it starts at, and the numbers after the first are not read', () => {
    expect(newsletterBlocks('3. três\n4. quatro')).toEqual([{ type: 'list', ordered: true, start: 3, items: [[{ text: 'três' }], [{ text: 'quatro' }]] }])
    expect(newsletterBlocks('1. um\n7. dois')).toEqual([{ type: 'list', ordered: true, items: [[{ text: 'um' }], [{ text: 'dois' }]] }])
    expect(newsletterBlocks('0. zero')).toEqual([{ type: 'list', ordered: true, start: 0, items: [[{ text: 'zero' }]] }])
    // After a blank line, a line that begins with a number and a dot is a list, as in Markdown: it shows its number.
    expect(newsletterBlocks('Texto.\n\n2026. Foi um ano bom.')).toEqual([
      { type: 'paragraph', content: [{ text: 'Texto.' }] },
      { type: 'list', ordered: true, start: 2026, items: [[{ text: 'Foi um ano bom.' }]] },
    ])
    // A bullet list is never given a start.
    expect(newsletterBlocks('- a')).toEqual([{ type: 'list', ordered: false, items: [[{ text: 'a' }]] }])
  })

  it('in the middle of a paragraph only `1.` starts a numbered list, so a sentence that wraps at a number stays whole', () => {
    expect(newsletterBlocks('O contador chegou a\n100. Um marco.')).toEqual([{ type: 'paragraph', content: [{ text: 'O contador chegou a 100. Um marco.' }] }])
    expect(newsletterBlocks('Passos:\n1. um\n2. dois')).toEqual([
      { type: 'paragraph', content: [{ text: 'Passos:' }] },
      { type: 'list', ordered: true, items: [[{ text: 'um' }], [{ text: 'dois' }]] },
    ])
    // A bullet always starts a list, and a number with more than nine digits is never a list number.
    expect(newsletterBlocks('Itens:\n- um')).toEqual([
      { type: 'paragraph', content: [{ text: 'Itens:' }] },
      { type: 'list', ordered: false, items: [[{ text: 'um' }]] },
    ])
    expect(newsletterBlocks('1234567890. dez dígitos')).toEqual([{ type: 'paragraph', content: [{ text: '1234567890. dez dígitos' }] }])
  })

  it('what is not a heading, a list or a paragraph shows as typed', () => {
    expect(newsletterBlocks('<div onclick="x()">oi</div>\n\n> citação\n\n---\n\n-sem espaço\n\n| a | b |\n\n+ item')).toEqual([
      { type: 'paragraph', content: [{ text: '<div onclick="x()">oi</div>' }] },
      { type: 'paragraph', content: [{ text: '> citação' }] },
      { type: 'paragraph', content: [{ text: '---' }] },
      { type: 'paragraph', content: [{ text: '-sem espaço' }] },
      { type: 'paragraph', content: [{ text: '| a | b |' }] },
      { type: 'paragraph', content: [{ text: '+ item' }] },
    ])
    expect(newsletterBlocks('')).toEqual([])
    expect(newsletterBlocks('\n \n')).toEqual([])
  })

  it('a rule line and a code fence show as typed, and are never a list item or code', () => {
    expect(newsletterBlocks('* * *\n\n- - -\n\n***\n\n_ _ _\n\n- -- -')).toEqual(['* * *', '- - -', '***', '_ _ _', '- -- -'].map((text) => ({ type: 'paragraph', content: [{ text }] })))
    expect(newsletterBlocks('```\nnpm test\n```')).toEqual([{ type: 'paragraph', content: [{ text: '``` npm test ```' }] }])
    // Two marks are not a rule line: `- -` is an item whose text is a dash.
    expect(newsletterBlocks('- -')).toEqual([{ type: 'list', ordered: false, items: [[{ text: '-' }]] }])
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
    // The `commit` line of the draft script is accepted, and is not part of the issue (R14).
    const named = { name: '2026-W50.md', text: file(`week: 2026-W50\ntitle: Semana 2026-W50\ntitleEn:\npublished: true\ncommit: ${'a'.repeat(40)}`, 'Texto.\n') }
    expect(newsletterIssues([named])).toEqual({ issues: [issues[1]], problems: [] })
  })

  it('names the file and the reason of each thing that stops the build, in name order, and keeps none of those files', () => {
    const { issues, problems } = newsletterIssues([
      { name: 'notes.md', text: file(`${HEADER}\npublished: false`) },
      { name: '2026-W54.md', text: file('week: 2026-W54\ntitle: x\npublished: true') },
      { name: '2026-W52.MD', text: file('week: 2026-W52\ntitle: x\npublished: true') },
      published('2026-W47'),
      { name: '2026-W46.md', text: file('week: 2026-W46\ntitle:\ntitleEn: Only English\npublished: true') },
      { name: '2026-W45.md', text: file('week: 2026-W45\ntitle: x\npublished: true', '\n \n') },
      { name: '2026-W44.md', text: file('week: 2026-W45\ntitle:\npublished: false') },
      { name: '2026-W43.md', text: file('week: 2026-W43\ntitle:\npublished: false', `Pre${char(0xfffd)}o.\n`) },
      { name: '2026-W42.md', text: file('week: 2026-W43\ntitle: x\npublished: true') },
      { name: '2026-W41.md', text: file('week: 2026-W41\ntitle: x\npublished: maybe') },
      { name: '2026-W40.md', text: 'No header here.\n' },
      { name: '2026-W39.md', text: file('week: 2026-W39\ntitle: x\ntitle: y\npublished: true') },
      { name: '2026-W38.md', text: file('week: 2026-W38\ntitle: x\nauthor: me\npublished: true') },
    ])
    expect(problems).toEqual([
      '2026-W38.md: the header has a line that is not `week`, `title`, `titleEn`, `published`, `commit` or `robot`: "author: me"',
      '2026-W39.md: the header has `title` twice',
      `2026-W40.md: ${NO_HEADER}`,
      `2026-W41.md: ${NO_FLAG}`,
      '2026-W42.md: the header says `week: 2026-W43`',
      '2026-W43.md: the file is not UTF-8',
      '2026-W44.md: the header says `week: 2026-W45`',
      '2026-W45.md: `published: true` with an empty body',
      '2026-W46.md: `published: true` with an empty `title`',
      '2026-W52.MD: the file name is not an ISO week, as in 2026-W50.md',
      '2026-W54.md: the file name is not an ISO week, as in 2026-W50.md',
      'notes.md: the file name is not an ISO week, as in 2026-W50.md',
    ])
    expect(issues.map((i) => i.week)).toEqual(['2026-W47'])
  })

  it('a published title needs a letter or a digit: quotes, dots and marks alone are an empty title', () => {
    for (const title of ['', '"', '""', "' '", '...', '***', '- -']) {
      expect(newsletterIssues([published('2026-W50', title)]), title).toEqual({ issues: [], problems: ['2026-W50.md: `published: true` with an empty `title`'] })
    }
    for (const title of ['2026', 'Ação', '"Selos"']) expect(newsletterIssues([published('2026-W50', title)]).problems, title).toEqual([])
    // A draft may have any title, and an empty body.
    expect(newsletterIssues([{ name: '2026-W50.md', text: file('week: 2026-W50\ntitle: ...\npublished: false', '') }])).toEqual({ issues: [], problems: [] })
  })

  it('a link the caller says is gone loses its address and keeps its text, in a paragraph, a list and a heading', () => {
    const body = '## [Saiu](https://example.com/items/saiu)\n\nVeja [Fica](https://example.com/items/fica) e [Saiu](https://example.com/items/saiu).\n\n- [Saiu](https://example.com/items/saiu): `parado`\n'
    const files = [{ name: '2026-W50.md', text: file(`${HEADER}\npublished: true`, body) }]
    const asked: string[] = []
    const { issues } = newsletterIssues(files, (href) => {
      asked.push(href)
      return href.endsWith('/saiu')
    })
    expect(issues[0].blocks).toEqual([
      { type: 'heading', level: 2, content: [{ text: 'Saiu' }] },
      { type: 'paragraph', content: [{ text: 'Veja ' }, { text: 'Fica', href: 'https://example.com/items/fica' }, { text: ' e ' }, { text: 'Saiu' }, { text: '.' }] },
      { type: 'list', ordered: false, items: [[{ text: 'Saiu' }, { text: ': ' }, { text: 'parado', code: true }]] },
    ])
    // Only the addresses of links are asked about, each time they appear.
    expect(asked).toEqual(['https://example.com/items/saiu', 'https://example.com/items/fica', 'https://example.com/items/saiu', 'https://example.com/items/saiu'])
    // Without a caller that says so, no link is gone.
    expect(JSON.stringify(newsletterIssues(files).issues[0].blocks).match(/"href"/g)).toHaveLength(4)
  })
})
