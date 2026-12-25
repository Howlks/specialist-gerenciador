// Terminal output: colors, formatting in the terminal's language and questions.
import { createInterface } from 'node:readline'
import { homedir } from 'node:os'
import { sep } from 'node:path'
import { hasHiddenChars, showHidden } from '@specialist-agent/core/private-catalog'
import { norm } from '@specialist-agent/core/text'
import { langOf, say as tx } from './lang.ts'

export { norm } from '@specialist-agent/core/text'

export const BRAND = 'Specialist Agent'
export const CLI = 'specialist-agent'

const colorOn = (() => {
  const env = process.env
  if (env.NO_COLOR) return false
  if (env.FORCE_COLOR && env.FORCE_COLOR !== '0') return true
  return !!(process.stdout && process.stdout.isTTY) && env.TERM !== 'dumb'
})()

const paint = (code: string) => (s: unknown) => (colorOn ? `\x1b[${code}m${String(s)}\x1b[0m` : String(s))
export const c = {
  bold: paint('1'),
  dim: paint('2'),
  red: paint('31'),
  green: paint('32'),
  yellow: paint('33'),
  cyan: paint('36'),
}

/** The color codes of `paint`, the only ones this program writes. */
const OWN_CODES = /(\x1b\[(?:0|1|2|31|32|33|36)m)/
/**
 * What goes to the terminal: names, descriptions and messages come from files and repositories other people wrote, so
 * anything that would move the cursor, erase a line or turn the text around shows as its code. Every line passes here.
 */
export const forTerminal = (text: string): string => {
  const lines = String(text).replace(/\r\n/g, '\n')
  return hasHiddenChars(lines) ? lines.split(OWN_CODES).map((part, i) => (i % 2 ? part : showHidden(part))).join('') : lines
}

export const say = (line = '') => console.log(forTerminal(line))
export const fail = (line: string) => console.error(c.red(forTerminal(line)))

/** The locale of numbers and dates. English dates show the month's name: 03/04 reads differently in each country. */
export const locale = () => (langOf() === 'pt' ? 'pt-BR' : 'en-US')

export const fmtStars = (n: unknown) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0)

export function relTime(iso: string | null | undefined, now = Date.now()): string {
  const t = Date.parse(String(iso))
  if (Number.isNaN(t)) return tx('sem data', 'no date')
  const d = (t - now) / 864e5
  const a = Math.abs(d)
  const RTF = new Intl.RelativeTimeFormat(locale(), { numeric: 'always' })
  if (a < 1) return tx('hoje', 'today')
  if (a < 45) return RTF.format(Math.round(d), 'day')
  if (a < 365) return RTF.format(Math.round(d / 30.4), 'month')
  return RTF.format(Math.round(d / 365), 'year')
}

export const daysAgo = (iso: string, now = Date.now()) => (now - Date.parse(iso)) / 864e5

export function fmtDate(iso: string | null | undefined): string {
  const t = Date.parse(String(iso))
  if (Number.isNaN(t)) return String(iso || tx('sem data', 'no date'))
  return new Date(t).toLocaleDateString(locale(), langOf() === 'pt' ? { timeZone: 'UTC' } : { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' })
}

/** Shows home folder paths as ~ to keep them shorter. */
export function tilde(p: string): string {
  const h = homedir()
  if (p === h) return '~'
  return p.startsWith(h + sep) ? '~' + p.slice(h.length) : p
}

function termWidth(): number {
  const cols = (process.stdout && process.stdout.columns) || 88
  return Math.max(60, Math.min(110, cols))
}

/** Wraps a long text into lines, with indentation. */
export function wrap(text: unknown, indent = 4, max = termWidth()): string {
  const room = Math.max(30, max - indent)
  const lines: string[] = []
  let line = ''
  for (const w of String(text || '').split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + w).length > room) {
      lines.push(line)
      line = w
    } else {
      line = line ? line + ' ' + w : w
    }
  }
  if (line) lines.push(line)
  return lines.map((l) => ' '.repeat(indent) + l).join('\n')
}

/** "label  value" line with the label aligned. */
export function field(label: string, value: unknown, pad = 16): void {
  if (value === undefined || value === null || value === '') return
  const first = '  ' + c.dim(label.padEnd(pad))
  const body = wrap(String(value), 2 + pad).slice(2 + pad)
  say(first + body)
}

export function isInteractive(): boolean {
  return !!(process.stdin && process.stdin.isTTY && process.stdout && process.stdout.isTTY)
}

/** Asks in the terminal. If the input ends without an answer, returns empty. */
export function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    let answered = false
    rl.on('close', () => {
      if (!answered) {
        answered = true
        process.stdout.write('\n')
        resolve('')
      }
    })
    rl.question(forTerminal(question), (answer) => {
      answered = true
      if (!process.stdin.isTTY) process.stdout.write('\n')
      rl.close()
      resolve(String(answer || '').trim())
    })
  })
}

/** An empty answer because there is nobody to ask (no terminal and nothing piped in): not a no, so the exit code is 1. */
export const nobodyAnswered = (answer: string) => !answer && !process.stdin.isTTY

/** What to say then: `--yes` is the way without a terminal. */
export const noTerminalText = (nothing: string) => tx(`Sem terminal para perguntar: rode de novo com --yes. ${nothing}`, `No terminal to ask in: run again with --yes. ${nothing}`)

export const isYes = (a: unknown) => /^(s|sim|y|yes)$/.test(norm(a))

/** Shows a command in a copyable form, with quotes where needed. */
export function quoteArg(a: unknown): string {
  const s = String(a)
  if (/^[\w@%+=:,./\\~-]+$/.test(s)) return s
  // Backslashes before a quote, or before the closing one, are doubled: "C:\\My Files\\" would swallow the quote.
  return '"' + s.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&') + '"'
}
