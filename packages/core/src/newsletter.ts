// The weekly newsletter files of data/newsletter/ (operations/weekly-newsletter.md R2, R7, R9 to R11, R14): the header of
// a file, the few blocks its body can hold and the list of published issues the data build keeps. Pure: the callers
// read the folder. The draft script reads `published` here too, so the script and the site agree on what is published.

/** An ISO week as the file names and the header write it: `2026-W50`. */
export const NEWSLETTER_WEEK_RE = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/

export interface NewsletterFile {
  /** `true` for `published: true` or `yes`, `false` for `published: false`, null when the header cannot be read. */
  published: boolean | null
  week: string
  title: string
  titleEn: string
  /** What the `commit` line says, as typed: the draft script writes it and reads it back (R14). Empty without one. */
  commit: string
  /** The mark the draft script leaves on what it wrote (R7), as typed. Empty without one. */
  robot: string
  /** The text after the header, with `\n` line ends; the whole text when there is no header. */
  body: string
  /** Why the header cannot be read, as the end of a build message; null when it can. */
  problem: string | null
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
  /** `start` is the number of the first item of a numbered list, when it is not 1. */
  | { type: 'list'; ordered: boolean; start?: number; items: NewsletterInline[][] }

export interface NewsletterIssue {
  week: string
  title: string
  titleEn: string
  blocks: NewsletterBlock[]
}

// The opening line, the lines between and the closing line.
const HEADER_RE = /^(\s*---[ \t]*\n)([\s\S]*?)(\n---[ \t]*(?:\n|$))/
const KEYS = ['week', 'title', 'titleEn', 'published', 'commit', 'robot'] as const
type Key = (typeof KEYS)[number]

/**
 * The values of a header. Its lines are the four keys a person fills in and the `commit` and `robot` of the draft script, in any
 * letter case, once each, and blank lines; anything else is a header the build does not guess at (a mistyped closing
 * line would swallow the text under it).
 */
function headerValues(header: string): { values: Record<Key, string>; problem: string | null } {
  const values: Record<Key, string> = { week: '', title: '', titleEn: '', published: '', commit: '', robot: '' }
  const seen = new Set<Key>()
  for (const raw of header.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const set = keyOf(line)
    if (!set) return { values, problem: `the header has a line that is not \`week\`, \`title\`, \`titleEn\`, \`published\`, \`commit\` or \`robot\`: "${line.slice(0, 40)}"` }
    if (seen.has(set.key)) return { values, problem: `the header has \`${set.key}\` twice` }
    seen.add(set.key)
    values[set.key] = set.value.replace(/\s+/g, ' ').trim()
  }
  return { values, problem: null }
}

/** The key a line of the header sets and the text after its colon; null for a line that sets none. */
function keyOf(line: string): { key: Key; value: string } | null {
  const pair = /^([A-Za-z]+)[ \t]*:([\s\S]*)$/.exec(line.trim())
  const key = pair && KEYS.find((k) => k.toLowerCase() === pair[1].toLowerCase())
  return pair && key ? { key, value: pair[2] } : null
}

/**
 * The same text with `commit: <id>` as the last line of its header, or with no `commit` line when there is no id
 * (R14). The other lines of the header and the text after it stay as they are. For a text with `\n` line ends and no
 * BOM, as the draft script writes it; one with no header comes back as it is.
 */
export const newsletterWithCommit = (text: string, commit: string): string => withLastLine(text, 'commit', commit)

/** The same for `robot: <mark>`, the mark of what the draft script wrote (R7). */
export const newsletterWithRobot = (text: string, mark: string): string => withLastLine(text, 'robot', mark)

function withLastLine(text: string, key: Key, value: string): string {
  const header = HEADER_RE.exec(text)
  if (!header) return text
  const [all, open, lines, close] = header
  const kept = lines.split('\n').filter((line) => keyOf(line)?.key !== key)
  return open + [...kept, ...(value ? [`${key}: ${value}`] : [])].join('\n') + close + text.slice(all.length)
}

/** A value without one pair of quotes around all of it. */
const unquoted = (value: string) => (/^(["'])(.*)\1$/.exec(value)?.[2] ?? value).trim()

/** The header and the body of a file. A BOM, CRLF line ends and blank lines before the header are accepted (R7). */
export function readNewsletter(text: string): NewsletterFile {
  const raw = String(text ?? '')
  // A BOM, by its code: an invisible character does not belong in the source.
  const clean = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).replace(/\r\n/g, '\n')
  const header = HEADER_RE.exec(clean)
  const unread = { published: null, week: '', title: '', titleEn: '', commit: '', robot: '', body: (header ? clean.slice(header[0].length) : clean).replace(/^\n+/, '') }
  if (!header) return { ...unread, problem: 'no header: a `---` line, the keys and a `---` line' }
  const { values, problem } = headerValues(header[2])
  if (problem) return { ...unread, problem }
  const flag = /^["']?([A-Za-z]+)["']?[ \t]*(?:#.*)?$/.exec(values.published)?.[1].toLowerCase()
  const published = flag === 'true' || flag === 'yes' ? true : flag === 'false' ? false : null
  return {
    ...unread,
    published,
    week: unquoted(values.week),
    title: unquoted(values.title),
    titleEn: unquoted(values.titleEn),
    commit: unquoted(values.commit),
    robot: unquoted(values.robot),
    problem: published === null ? 'the header has no `published: true` or `published: false`' : null,
  }
}

// The ASCII punctuation marks: a backslash before one of them shows the mark (R2).
const PUNCTUATION_RE = /[!-/:-@[-`{-~]/
// An address the page can link to: https, with no quote, angle bracket, backtick or backslash and no space, control
// or invisible character (Unicode separators, controls and format marks).
const ADDRESS_RE = /^https:\/\/[^<>"'`\\\p{Z}\p{Cc}\p{Cf}]+$/u

/** True for an address that passes the filter, reads as a URL and has no user name or password in it. */
function linkable(href: string): boolean {
  if (!ADDRESS_RE.test(href)) return false
  try {
    const url = new URL(href)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

/**
 * The link that starts at `src[at]` (a `[`): its text, its address and where it ends. The address goes up to the `)`
 * that closes it, so an address with its own pair of parentheses stays whole. Null when it is not an https link.
 */
function linkAt(src: string, at: number): { text: string; href: string; end: number } | null {
  let text = ''
  let i = at + 1
  for (; i < src.length && src[i] !== ']'; i++) {
    if (src[i] === '[') return null
    if (src[i] === '\\' && i + 1 < src.length && PUNCTUATION_RE.test(src[i + 1])) i++
    text += src[i]
  }
  if (src[i] !== ']' || src[i + 1] !== '(') return null
  let close = -1
  for (let j = i + 2, depth = 0; j < src.length && close < 0; j++) {
    if (src[j] === '(') depth++
    else if (src[j] === ')' && depth-- === 0) close = j
  }
  if (close < 0) return null
  const href = src.slice(i + 2, close)
  if (!text.trim() || !linkable(href)) return null
  return { text, href, end: close + 1 }
}

/**
 * The pieces of one line. Only two marks are read: `[text](https://…)` and `` `code` `` between single backticks.
 * Everything else shows as typed: HTML, emphasis marks, an image, a run of backticks, a link that is not https (R10).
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
      let run = 1
      while (src[i + run] === '`') run++
      // One backtick opens code up to the next backtick that stands alone; a run of them opens nothing.
      let end = -1
      for (let j = i + 1; run === 1 && j < src.length && end < 0; j++) {
        if (src[j] !== '`') continue
        let closing = 1
        while (src[j + closing] === '`') closing++
        if (closing === 1) end = j
        else j += closing - 1
      }
      if (end > 0) {
        flush()
        out.push({ text: src.slice(i + 1, end), code: true })
        i = end + 1
      } else {
        // A fence or any run of backticks, and a backtick with no pair, stay as typed.
        text += src.slice(i, i + run)
        i += run
      }
      continue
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
 * comes out flat. A numbered list keeps the number it starts at, and only `1.` starts one in the middle of a
 * paragraph, so a sentence that happens to begin a line with a number stays whole. A line of only `-`, `*` or `_`
 * marks is text. Lines together are one paragraph.
 */
export function newsletterBlocks(body: string): NewsletterBlock[] {
  const blocks: NewsletterBlock[] = []
  let paragraph: string[] = []
  // Typed by the cast: `end` empties it from inside a closure, which the type narrowing does not follow.
  let list = null as { ordered: boolean; start: number; items: string[] } | null
  const end = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: newsletterInline(paragraph.join(' ')) })
    if (list) blocks.push({ type: 'list', ordered: list.ordered, ...(list.start !== 1 ? { start: list.start } : {}), items: list.items.map(newsletterInline) })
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
    const item = /^(?:[-*_][ \t]*){3,}$/.test(line) ? null : /^(?:[-*]|(\d{1,9})\.)[ \t]+(.+)$/.exec(line)
    const number = item?.[1] === undefined ? null : Number(item[1])
    if (item && !(paragraph.length && number !== null && number !== 1)) {
      const ordered = number !== null
      if (paragraph.length || list?.ordered !== ordered) end()
      list ??= { ordered, start: number ?? 1, items: [] }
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

// What a file that is not UTF-8 turns into when it is read as UTF-8.
const NOT_UTF8 = String.fromCharCode(0xfffd)

/**
 * The published files, newest week first, and what stops the data build (R9, R11). `name` is the file name, as in
 * `2026-W50.md`; the files are taken in name order, whatever order the folder gave. A draft is checked too, and never
 * goes in. `gone(href)` says that a link points to a page the site no longer has: the link loses its address and keeps
 * its text.
 */
export function newsletterIssues(files: readonly { name: string; text: string }[], gone: (href: string) => boolean = () => false): { issues: NewsletterIssue[]; problems: string[] } {
  const issues: NewsletterIssue[] = []
  const problems: string[] = []
  for (const { name, text } of [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const week = /^(.*)\.md$/.exec(name)?.[1] ?? ''
    const file = readNewsletter(text)
    if (!NEWSLETTER_WEEK_RE.test(week)) problems.push(`${name}: the file name is not an ISO week, as in 2026-W50.md`)
    else if (String(text).includes(NOT_UTF8)) problems.push(`${name}: the file is not UTF-8`)
    else if (file.problem) problems.push(`${name}: ${file.problem}`)
    else if (file.week !== week) problems.push(`${name}: the header says \`week: ${file.week}\``)
    else if (!file.published) continue
    else if (!/[\p{L}\p{N}]/u.test(file.title)) problems.push(`${name}: \`published: true\` with an empty \`title\``)
    else {
      const blocks = withoutGone(newsletterBlocks(file.body), gone)
      if (blocks.length) issues.push({ week, title: file.title, titleEn: file.titleEn, blocks })
      else problems.push(`${name}: \`published: true\` with an empty body`)
    }
  }
  issues.sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0))
  return { issues, problems }
}
