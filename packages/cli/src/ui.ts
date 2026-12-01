// Terminal output: colors, Portuguese formatting and questions.
import { createInterface } from 'node:readline'
import { homedir } from 'node:os'
import { sep } from 'node:path'
import { norm } from '@specialist-agent/core/text'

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

export const say = (line = '') => console.log(line)
export const fail = (line: string) => console.error(c.red(line))

const NF = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
export const fmtStars = (n: unknown) => NF.format(Number(n) || 0)

const RTF = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'always' })
export function relTime(iso: string | null | undefined, now = Date.now()): string {
  const t = Date.parse(String(iso))
  if (Number.isNaN(t)) return 'sem data'
  const d = (t - now) / 864e5
  const a = Math.abs(d)
  if (a < 1) return 'hoje'
  if (a < 45) return RTF.format(Math.round(d), 'day')
  if (a < 365) return RTF.format(Math.round(d / 30.4), 'month')
  return RTF.format(Math.round(d / 365), 'year')
}

export const daysAgo = (iso: string, now = Date.now()) => (now - Date.parse(iso)) / 864e5

export function fmtDate(iso: string | null | undefined): string {
  const t = Date.parse(String(iso))
  if (Number.isNaN(t)) return String(iso || 'sem data')
  return new Date(t).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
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
    rl.question(question, (answer) => {
      answered = true
      if (!process.stdin.isTTY) process.stdout.write('\n')
      rl.close()
      resolve(String(answer || '').trim())
    })
  })
}

export const isYes = (a: unknown) => /^(s|sim|y|yes)$/.test(norm(a))

/** Shows a command in a copyable form, with quotes where needed. */
export function quoteArg(a: unknown): string {
  const s = String(a)
  if (/^[\w@%+=:,./\\~-]+$/.test(s)) return s
  return '"' + s.replace(/"/g, '\\"') + '"'
}
