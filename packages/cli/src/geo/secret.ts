// The user's API keys for `geo ask` (spec core/cli-geo-ask.md): typed in a hidden prompt, kept only in this
// process's memory and removed from every text the process can show or write.

/** The terminal the command talks to: the real one in use, a fake one in the tests. */
import { say as tx } from '../lang.ts'
export interface TtyInput {
  isTTY?: boolean
  setRawMode?: (on: boolean) => unknown
  setEncoding?: (enc: BufferEncoding) => unknown
  on(event: 'data', listener: (chunk: string | Buffer) => void): unknown
  removeListener(event: 'data', listener: (chunk: string | Buffer) => void): unknown
  resume?: () => unknown
  pause?: () => unknown
}
export interface TtyOutput {
  isTTY?: boolean
  write(text: string): unknown
}

/** Ctrl+C at a prompt: the run stops before anything is sent. */
export class Aborted extends Error {
  constructor() {
    super('aborted')
    this.name = 'Aborted'
  }
}

const REDACTED = '[redacted]'
// Header values and key shapes, also in texts the providers send back (an error that echoes the request).
// The value classes stop at quotes and backslashes, so a JSON string around them stays valid.
const HEADER_VALUES = [
  /(authorization["']?\s*[:=]\s*["']?)(?:bearer\s+)?[^\s"'\\,}]+/gi,
  /(x-goog-api-key["']?\s*[:=]\s*["']?)[^\s"'\\,}]+/gi,
  /(bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi,
  /(key=)[A-Za-z0-9._~-]{16,}/gi,
]
const KEY_SHAPES = [/\bsk-[A-Za-z0-9_-]{6,}/g, /\bpplx-[A-Za-z0-9_-]{6,}/g, /\bAIza[0-9A-Za-z_-]{10,}/g]

/** Holds the typed keys and takes them out of any text: the keys themselves, their URL-encoded form and every header value. */
export class Redactor {
  private readonly secrets: string[] = []

  add(secret: string): void {
    if (!secret) return
    for (const s of [secret, encodeURIComponent(secret)]) if (!this.secrets.includes(s)) this.secrets.push(s)
    this.secrets.sort((a, b) => b.length - a.length)
  }

  /** True when the text still carries one of the typed keys. */
  leaks(text: string): boolean {
    return this.secrets.some((s) => text.includes(s))
  }

  redact(value: unknown): string {
    let text = typeof value === 'string' ? value : String(value)
    for (const s of this.secrets) text = text.split(s).join(REDACTED)
    for (const re of HEADER_VALUES) text = text.replace(re, `$1${REDACTED}`)
    for (const re of KEY_SHAPES) text = text.replace(re, REDACTED)
    return text
  }
}

/** A key as the providers issue them: 20 to 300 visible ASCII characters, no spaces. */
export const looksLikeKey = (text: string): boolean => /^[\x21-\x7e]{20,300}$/.test(text)

/** An argument that looks like an API key (or a flag carrying one): refused without showing it. */
export function argLooksLikeKey(arg: string): boolean {
  const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : arg
  if (/^-{1,2}[a-z-]*(key|token|secret)/i.test(arg)) return true
  return KEY_SHAPES.some((re) => new RegExp(re.source).test(value))
}

/**
 * Reads one line from the terminal in raw mode. Hidden: nothing typed is shown, not even a mask. Enter ends, Backspace
 * erases, Ctrl+U clears, Ctrl+C throws Aborted, escape sequences (arrows, bracketed paste) are dropped.
 * Visible: each printable character is echoed (the y/N answer).
 */
export function readLine(question: string, input: TtyInput, output: TtyOutput, { hidden }: { hidden: boolean }): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = ''
    let escape: 0 | 1 | 2 = 0 // 1: after ESC; 2: inside a CSI sequence (ESC [ ... final byte)
    output.write(question)
    const finish = () => {
      input.removeListener('data', onData)
      input.setRawMode?.(false)
      input.pause?.()
      output.write('\n')
    }
    const onData = (chunk: string | Buffer) => {
      for (const ch of String(chunk)) {
        if (escape === 1) {
          escape = ch === '[' ? 2 : 0
          continue
        }
        if (escape === 2) {
          if (ch >= '@' && ch <= '~') escape = 0
          continue
        }
        if (ch === '\u001b') escape = 1
        else if (ch === '\u0003') {
          buf = ''
          finish()
          reject(new Aborted())
          return
        } else if (ch === '\r' || ch === '\n') {
          finish()
          resolve(buf.trim())
          buf = ''
          return
        } else if (ch === '\u007f' || ch === '\b') {
          if (buf) {
            buf = buf.slice(0, -1)
            if (!hidden) output.write('\b \b')
          }
        } else if (ch === '\u0015') buf = ''
        else if (ch === '\u0004') {
          if (!buf) {
            finish()
            resolve('')
            return
          }
        } else if (ch >= ' ') {
          buf += ch
          if (!hidden) output.write(ch)
        }
      }
    }
    input.setEncoding?.('utf8')
    input.setRawMode?.(true)
    input.on('data', onData)
    input.resume?.()
  })
}

type Write = (chunk: unknown, ...rest: unknown[]) => boolean

/**
 * For the length of the run, every byte this process writes to the terminal goes through the redactor, stack traces are
 * off and an uncaught error prints one redacted line instead of the error object (with its request and headers).
 * Returns the function that puts everything back.
 */
export function guardProcess(redactor: Redactor, proc: NodeJS.Process = process): () => void {
  const streams = [proc.stdout, proc.stderr]
  const originals = streams.map((s) => s.write)
  streams.forEach((s, i) => {
    const original = originals[i] as unknown as Write
    const guarded: Write = (chunk, ...rest) => original.call(s, redactor.redact(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)), ...rest)
    s.write = guarded as typeof s.write
  })
  const limit = Error.stackTraceLimit
  Error.stackTraceLimit = 0
  const onFatal = (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    originals[1]!.call(proc.stderr, redactor.redact(tx(`  Algo deu errado: ${message.slice(0, 200)}\n`, `  Something went wrong: ${message.slice(0, 200)}\n`)))
    proc.exit(1)
  }
  proc.on('uncaughtException', onFatal)
  proc.on('unhandledRejection', onFatal)
  return () => {
    streams.forEach((s, i) => {
      s.write = originals[i]!
    })
    Error.stackTraceLimit = limit
    proc.removeListener('uncaughtException', onFatal)
    proc.removeListener('unhandledRejection', onFatal)
  }
}
