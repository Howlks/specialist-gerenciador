// The weekly newsletter files of data/newsletter/ (operations/weekly-newsletter.md R2, R7, R9 to R11): the header of
// a file, the few blocks its body can hold and the list of published issues the data build keeps. Pure: the callers
// read the folder. The draft script reads `published` here too, so the script and the site agree on what is published.

/** An ISO week as the file names and the header write it: `2026-W50`. */
export const NEWSLETTER_WEEK_RE = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/

export interface NewsletterFile {
  /** `true` for `published: true` or `yes`, `false` for `published: false`, null with no header or with any other value. */
  published: boolean | null
  week: string
  title: string
  titleEn: string
  /** The text after the header, with `\n` line ends; the whole text when there is no header. */
  body: string
}

/** A piece of a line: plain text, inline code (`code`) or an https link (`href`). */
export interface NewsletterInline {
  text: string
  href?: string
  code?: true
}

export type NewsletterBlock =
  | { type: 'heading'; level: 2 | 3; content: NewsletterInline[] }
  | { type: 'paragraph'; content: NewsletterInline[] }
  | { type: 'list'; ordered: boolean; items: NewsletterInline[][] }

export interface NewsletterIssue {
  week: string
  title: string
  titleEn: string
  blocks: NewsletterBlock[]
}

const HEADER_RE = /^\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/
const PUBLISHED_RE = /^published[ \t]*:[ \t]*["']?([A-Za-z]+)["']?[ \t]*(?:#.*)?$/im

/** The value of one header key: the rest of its line, without one pair of quotes around it. */
function field(header: string, key: string): string {
  const value = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'im').exec(header)?.[1].trim() ?? ''
  return (/^(["'])(.*)\1$/.exec(value)?.[2] ?? value).trim()
}

/** The header and the body of a file. A BOM, CRLF line ends and blank lines before the header are accepted (R7). */
export function readNewsletter(text: string): NewsletterFile {
  const raw = String(text ?? '')
  // A BOM, by its code: an invisible character does not belong in the source.
  const clean = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).replace(/\r\n/g, '\n')
  const header = HEADER_RE.exec(clean)
  const flag = header && PUBLISHED_RE.exec(header[1])?.[1].toLowerCase()
  return {
    published: flag === 'true' || flag === 'yes' ? true : flag === 'false' ? false : null,
    week: header ? field(header[1], 'week') : '',
    title: header ? field(header[1], 'title') : '',
    titleEn: header ? field(header[1], 'titleEn') : '',
    body: (header ? clean.slice(header[0].length) : clean).replace(/^\n+/, ''),
  }
}

// The ASCII punctuation marks: a backslash before one of them shows the mark (R2).
const PUNCTUATION_RE = /[!-/:-@[-`{-~]/
// An address the page can link to: https, with no space, quote, angle bracket, backtick or backslash, that reads as a URL.
const HTTPS_RE = /^https:\/\/[^\s<>"'`\\]+$/
function linkable(href: string): boolean {
  if (!HTTPS_RE.test(href)) return false
  try {
    return new URL(href).protocol === 'https:'
  } catch {
    return false
  }
}

/** The link that starts at `src[at]` (a `[`): its text, its address and where it ends. Null when it is not an https link. */
function linkAt(src: string, at: number): { text: string; href: string; end: number } | null {
  let text = ''
  let i = at + 1
  for (; i < src.length && src[i] !== ']'; i++) {
    if (src[i] === '[') return null
    if (src[i] === '\\' && i + 1 < src.length && PUNCTUATION_RE.test(src[i + 1])) i++
    text += src[i]
  }
  if (src[i] !== ']' || src[i + 1] !== '(') return null
  const close = src.indexOf(')', i + 2)
  if (close < 0) return null
  const href = src.slice(i + 2, close)
  if (!text.trim() || !linkable(href)) return null
  return { text, href, end: close + 1 }
}

/**
 * The pieces of one line. Only two marks are read: `[text](https://…)` and `` `code` ``. Everything else shows as
 * typed: HTML, emphasis marks, an image, a link that is not https (R10).
 */
export function newsletterInline(line: string): NewsletterInline[] {
  const src = String(line ?? '')
  const out: NewsletterInline[] = []
  let text = ''
  const flush = () => {
    if (text) out.push({ text })
    text = ''
  }
  for (let i = 0; i < src.length; ) {
    const c = src[i]
    if (c === '\\' && i + 1 < src.length && PUNCTUATION_RE.test(src[i + 1])) {
      text += src[i + 1]
      i += 2
      continue
    }
    // An image is not shown: its mark stays as typed, the address included.
    if (c === '!' && src[i + 1] === '[') {
      const image = linkAt(src, i + 1)
      text += image ? src.slice(i, image.end) : c
      i = image ? image.end : i + 1
      continue
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1)
      if (end > i + 1) {
        flush()
        out.push({ text: src.slice(i + 1, end), code: true })
        i = end + 1
        continue
      }
    }
    if (c === '[') {
      const link = linkAt(src, i)
      if (link) {
        flush()
        out.push({ text: link.text, href: link.href })
        i = link.end
        continue
      }
    }
    text += c
    i++
  }
  flush()
  return out
}

/**
 * The blocks of a body (R10). A heading is `#` to `######`: level 2 for one or two marks, 3 for more. A list is lines
 * that start with `- `, `* ` or a number and a dot; a line right after an item continues it, and a list inside a list
 * comes out flat. Lines together are one paragraph.
 */
export function newsletterBlocks(body: string): NewsletterBlock[] {
  const blocks: NewsletterBlock[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const end = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: newsletterInline(paragraph.join(' ')) })
    if (list) blocks.push({ type: 'list', ordered: list.ordered, items: list.items.map(newsletterInline) })
    paragraph = []
    list = null
  }
  for (const raw of String(body ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) {
      end()
      continue
    }
    const heading = /^(#{1,6})[ \t]+(.+)$/.exec(line)
    if (heading) {
      end()
      blocks.push({ type: 'heading', level: heading[1].length <= 2 ? 2 : 3, content: newsletterInline(heading[2]) })
      continue
    }
    const item = /^(?:[-*]|(\d{1,9})\.)[ \t]+(.+)$/.exec(line)
    if (item) {
      const ordered = item[1] !== undefined
      if (paragraph.length || (list && list.ordered !== ordered)) end()
      list ??= { ordered, items: [] }
      list.items.push(item[2])
      continue
    }
    if (list) list.items[list.items.length - 1] += ` ${line}`
    else paragraph.push(line)
  }
  end()
  return blocks
}

/** The same blocks, with every link the caller says is gone turned into its text. */
function withoutGone(blocks: NewsletterBlock[], gone: (href: string) => boolean): NewsletterBlock[] {
  const pieces = (content: NewsletterInline[]) => content.map((piece) => (piece.href && gone(piece.href) ? { text: piece.text } : piece))
  return blocks.map((block) => (block.type === 'list' ? { ...block, items: block.items.map(pieces) } : { ...block, content: pieces(block.content) }))
}

/**
 * The published files, newest week first, and what stops the data build (R9, R11). `name` is the file name, as in
 * `2026-W50.md`. A draft is checked too, and never goes in. `gone(href)` says that a link points to a page the site no
 * longer has: the link loses its address and keeps its text.
 */
export function newsletterIssues(files: readonly { name: string; text: string }[], gone: (href: string) => boolean = () => false): { issues: NewsletterIssue[]; problems: string[] } {
  const issues: NewsletterIssue[] = []
  const problems: string[] = []
  for (const { name, text } of files) {
    const week = /^(.*)\.md$/.exec(name)?.[1] ?? ''
    if (!NEWSLETTER_WEEK_RE.test(week)) {
      problems.push(`${name}: the file name is not an ISO week, as in 2026-W50.md`)
      continue
    }
    const file = readNewsletter(text)
    if (file.published === null) problems.push(`${name}: no header that says \`published: true\` or \`published: false\``)
    else if (file.week !== week) problems.push(`${name}: the header says \`week: ${file.week}\``)
    else if (file.published && !file.title) problems.push(`${name}: \`published: true\` with an empty \`title\``)
    else if (file.published) issues.push({ week, title: file.title, titleEn: file.titleEn, blocks: withoutGone(newsletterBlocks(file.body), gone) })
  }
  issues.sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0))
  return { issues, problems }
}
