// What a backup must never carry: secret files, values in a known key format, connector env and header values, and the
// person's home folder. Pure (no node:): the Drive and Git backups use it.
// The key formats and the masking are the library's own (specialist-context), so a secret means the same everywhere.
import { MASK, hasKeyFormat, isPlainSecretEntry, isVariableReference, maskSecrets } from 'specialist-context/browser'
import { showHidden } from '../private-catalog.ts'

/** Why an item stays out of a backup. */
export type SecretReason = 'secretFile' | 'secretText' | 'link'

const SECRET_FILES = [/^\.env$/i, /^\.env\..+$/i, /\.pem$/i, /\.key$/i, /\.p12$/i, /\.pfx$/i, /^id_rsa/i, /^id_ed25519/i]
const SAFE_ENV_FILES = /^\.env\.(example|sample|template)$/i

/** Known secret formats besides the library's: a private key block and a long Bearer credential. */
const EXTRA_FORMATS = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/]

/**
 * The file name says it holds a secret: `.env` and `.env.*` (except `.env.example`, `.env.sample` and `.env.template`),
 * `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` and `id_ed25519*`. Only the last path segment counts.
 */
export function isSecretFileName(path: string): boolean {
  const name = path.split(/[\\/]/).pop() ?? ''
  if (SAFE_ENV_FILES.test(name)) return false
  return SECRET_FILES.some((r) => r.test(name))
}

/** The text has a value in a known key format (the library's formats, a private key block, a long Bearer credential). */
export function hasSecret(text: string): boolean {
  return hasKeyFormat(text) || EXTRA_FORMATS.some((r) => r.test(text))
}

const ASSIGNED = /(?:^|[\s"'`{,;(])([A-Za-z][A-Za-z0-9_-]{1,60})["'`]?\s*[:=]\s*["'`]?([A-Za-z0-9_\-+/=.~]{16,})(?![\w(])/g
const PLACEHOLDER = /your|seu[-_]|example|exemplo|sample|placeholder|change|replace|dummy|fake|xxx|\.\.\.|process\.env|environ/i

/**
 * The text gives a value to a name that says secret (`API_KEY=...`, `"clientSecret": "..."`), and the value looks
 * generated: 16 characters or more, letters and digits, at least 10 different ones, and not an example. It finds what has
 * no known format; the example values a skill documents (`API_KEY=your-key`) do not count.
 */
export function hasAssignedSecret(text: string): boolean {
  for (const [, name, value] of text.matchAll(ASSIGNED)) {
    if (!isPlainSecretEntry(name!, value!) || PLACEHOLDER.test(value!)) continue
    if (/\d/.test(value!) && /[A-Za-z]/.test(value!) && new Set(value).size >= 10) return true
  }
  return false
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The text with the home folder replaced by `~`: with `/` or `\` (also doubled, as inside JSON), in any case, and
 * whatever follows it except another letter, digit, `_` or `-` (`/home/ana` does not take a piece of `/home/anabela`,
 * but `/home/ana,`, `/home/ana:/bin`, `[/home/ana]` and `C:\Users\Ana.` all lose it). A Windows home is also found in
 * its Git Bash and WSL forms (`/c/Users/Ana`, `/mnt/c/Users/Ana`).
 */
export function toTilde(text: string, home: string): string {
  const parts = home.split(/[\\/]+/).filter(Boolean)
  if (!parts.length) return text
  const sep = '[\\\\/]+'
  const drive = /^([A-Za-z]):$/.exec(parts[0]!)
  let head: string
  if (drive) {
    const letter = drive[1]!
    // `C:\Users\Ana`, `/c/Users/Ana` and `/mnt/c/Users/Ana`.
    head = `(?:${letter}:|${sep}(?:mnt${sep})?${letter}(?=[\\\\/]))${parts.length > 1 ? sep : ''}`
    parts.shift()
  } else head = /^[\\/]/.test(home) ? sep : ''
  const re = new RegExp(head + parts.map(escapeRegExp).join(sep) + '(?![\\p{L}\\p{N}_-])', 'giu')
  return text.replace(re, '~')
}

/**
 * The receiving side of `toTilde` for a connector's texts (the AIs start a connector without a shell, so a `~` would
 * never be expanded): a `~` at the start of a text, or right after `=`, followed by `/`, `\` or the end, becomes this
 * computer's home folder.
 */
export function fromTilde(text: string, home: string): string {
  return text.replace(/(^|=)~(?=[\\/]|$)/g, (_, before: string) => before + home)
}

/** Every text inside a connector's configuration through `fromTilde` (keys stay as they are). */
export function expandConnector<T>(value: T, home: string): T {
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return fromTilde(x, home)
    if (Array.isArray(x)) return x.map(walk)
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([a, b]) => [a, walk(b)]))
    return x
  }
  return walk(value) as T
}

/** What came out of a connector's configuration: the names of the fields, never the values. */
export interface CleanConnector {
  value: Record<string, unknown>
  /** `env.API_KEY`, `headers.Authorization`, `args`, `url`... in the order found. */
  fields: string[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** A text with its secrets masked and the home folder as `~`; `changed` only for the masking. */
function cleanText(v: string, home: string): { text: string; changed: boolean } {
  const masked = hasSecret(v) && maskSecrets(v) === v ? MASK : maskSecrets(v)
  return { text: toTilde(masked, home), changed: masked !== v }
}

/**
 * A connector's configuration fit to leave the computer: every `env` and `headers` value becomes `""` (a variable
 * reference such as `${TOKEN}` stays: it is not the secret), and any other text with a secret (command, arguments,
 * address) is masked with `***`, also when only the name before it says so (`--token`, `abc`; `X-Api-Key: abc`; an
 * `oauth.clientSecret`). The home folder becomes `~` everywhere.
 */
export function cleanConnector(config: Record<string, unknown>, home: string): CleanConnector {
  const fields: string[] = []
  const value: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(config)) {
    if ((k === 'env' || k === 'headers') && isObj(v)) {
      const out: Record<string, unknown> = {}
      for (const [name, x] of Object.entries(v)) {
        const keep = typeof x === 'string' && (x === '' || isVariableReference(x))
        out[name] = keep ? x : ''
        if (!keep) fields.push(`${k}.${name}`)
      }
      value[k] = out
      continue
    }
    let changed = false
    const walk = (x: unknown): unknown => {
      if (typeof x === 'string') {
        const c = cleanText(x, home)
        changed ||= c.changed
        const header = /^([\w-]+):\s*(.+)$/.exec(c.text)
        if (header && !header[2]!.startsWith('//') && !header[2]!.includes(MASK) && isPlainSecretEntry(header[1]!, header[2])) {
          changed = true
          return `${header[1]}: ${MASK}`
        }
        return c.text
      }
      if (Array.isArray(x)) {
        return x.map((one, i) => {
          const pair = `${x[i - 1]} ${one}`
          // An option and its value in separate arguments: alone, the value says nothing.
          if (typeof one === 'string' && !one.startsWith('-') && typeof x[i - 1] === 'string' && x[i - 1].startsWith('-') && !x[i - 1].includes('=') && maskSecrets(pair) !== pair && maskSecrets(one) === one) {
            changed = true
            return MASK
          }
          return walk(one)
        })
      }
      if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([a, b]) => [a, secretEntry(a, b) ? '' : walk(b)]))
      return x
    }
    const secretEntry = (name: string, x: unknown) => {
      const secret = typeof x === 'string' && isPlainSecretEntry(name, x)
      changed ||= secret
      return secret
    }
    value[k] = secretEntry(k, v) ? '' : walk(v)
    if (changed) fields.push(k)
  }
  return { value, fields }
}

/** Every text inside a value (a manifest, a record) with its secrets masked and the home folder as `~`. */
export function cleanStrings<T>(value: T, home: string): T {
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return cleanText(x, home).text
    if (Array.isArray(x)) return x.map(walk)
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([a, b]) => [a, walk(b)]))
    return x
  }
  return walk(value) as T
}

/** Everything in a connector's configuration that decides what it runs, so nothing comes in without being shown. */
export function connectorRuns(c: Record<string, unknown>): string {
  const word = (x: unknown) => (typeof x === 'string' && x !== '' && !/\s/.test(x) ? x : JSON.stringify(x))
  // A name with a space or a `=` in it would read as another field.
  const field = (name: string, v: unknown) => `${/^[^\s="]+$/.test(name) ? name : JSON.stringify(name)}=${word(v)}`
  const { command, args, url, env, headers, type: _type, ...rest } = c
  const vars = isObj(env) ? Object.entries(env).filter(([, v]) => v !== '').map(([k, v]) => field(k, v)) : env === undefined ? [] : [field('env', env)]
  const list = Array.isArray(args) ? args.map(word) : args === undefined ? [] : [field('args', args)]
  const main = [command, url].filter((x) => x !== undefined)
  // `${GITHUB_TOKEN}` in a header goes to the address, so a header with a value shows too.
  const heads = isObj(headers) ? Object.entries(headers).filter(([, v]) => v !== '').map(([k, v]) => field(`headers.${k}`, v)) : headers === undefined ? [] : [field('headers', headers)]
  return showHidden([...vars, ...(main[0] === undefined ? [] : [word(main[0])]), ...list, ...main.slice(1).map(word), ...heads, ...Object.entries(rest).map(([k, v]) => field(k, v))].join(' '), { exact: true })
}
