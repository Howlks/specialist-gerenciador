// The agent server, only on 127.0.0.1. Serves the manager window and its API.
//
// Security:
// - listens only on the computer itself (127.0.0.1), never on the network;
// - checks the Host (against DNS rebinding) and the Origin (other sites do not call the API);
// - the API asks for the secret code created at install, in an HttpOnly and SameSite=Strict cookie
//   (the window) or in the Authorization header (the terminal and the MCP connector, which read the user's file);
// - the secret code never goes in a URL: to open the window, the terminal asks for an entry code
//   that is single-use and valid for 2 minutes (the URL shows up in the system process list);
// - the window cannot be put inside another site (frame-ancestors 'none') and only loads what came with it;
// - the window cookie is not the secret code, and changing what is installed needs the window key: a value that only
//   the window opened by the shortcut (or by the terminal) receives, in a # of the URL, and that the browser never sends on its own.
//   Whoever only has the cookie reads the state and makes requests, but nothing runs without the confirmation in a real window.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { PLAYER_ORIGINS, THUMBNAIL_ORIGIN } from '@specialist-agent/core/media'
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { CLAIM_FRAGMENT, COOKIE, PROFILE_REQUESTS, ROUTES, WINDOW_HEADER } from '../shared/routes.ts'
import { SITE_ORIGIN } from '../shared/site.ts'
import type { Events } from './events.ts'
import { writeText } from './files.ts'
import { type Log, errorText, errorTextWithoutPath } from './log.ts'

export const DEFAULT_PORT = 47821
/** How many consecutive ports the agent tries starting from the requested one, if the first is taken (another user, another program). */
export const PORT_RANGE = 10
export { COOKIE, WINDOW_HEADER }
/** The cookie carries the port in its name: two agents in the same browser (different ports) do not step on each other's cookie. */
export const cookieName = (port: number) => `${COOKIE}_${port}`
/** Minimum interval between two new windows requested through the new-window path. */
const NEW_WINDOW_INTERVAL = 15e3
const MAX_BODY = 1024 * 1024
const ENTRY_VALIDITY = 120e3
/** How many window keys stay valid (the newest ones). */
const MAX_WINDOWS = 20

/** The window cookie value: derived from the secret code, never the code itself (which works in Authorization). */
export const cookieValue = (token: string) => createHmac('sha256', token).update('sa-cookie-janela').digest('base64url')
const summary = (s: string) => createHash('sha256').update(s).digest('hex')

export { SITE_ORIGIN }

/**
 * The window's content policy. `thumbnails` (the feed switch `app.videoThumbnails`, drawer-and-media.md R27) adds
 * YouTube's thumbnail host to `img-src`; off, nothing goes to YouTube before the click.
 */
export const contentPolicy = (thumbnails = false) =>
  [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: https://*.googleusercontent.com ${SITE_ORIGIN}${thumbnails ? ' ' + THUMBNAIL_ORIGIN : ''}`,
    `media-src 'self' ${SITE_ORIGIN}`,
    // Creator videos: only the official player, loaded after the click.
    `frame-src ${PLAYER_ORIGINS.join(' ')}`,
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')

/** The content policy with the switch off: the default, and the one of the pages outside the window. */
export const CSP = contentPolicy(false)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}

export interface CallContext {
  languages: string[]
  /** The call came from a window opened by the shortcut or by the terminal (with the window key). */
  confirmed: boolean
  /** Keeps only the calling window's key: the other windows enter again. Returns how many keys were dropped. */
  onlyThisWindow?: () => number
}

export interface ServerOptions {
  port: number
  token: string
  version: string
  /** Folder with the already built window (index.html and assets). */
  uiDir: string | null
  methods: ReadonlySet<string>
  call: (method: string, args: unknown[], ctx: CallContext) => Promise<unknown>
  events: Events
  log: Log
  /** Install request coming from the terminal or the MCP connector. */
  onRequest?: (ids: string[]) => void
  /** Profile request from the terminal: whether a window shows it, or null when the request is not valid (core/profile-requests.md R1). */
  onProfileRequest?: (body: unknown) => { window: boolean } | null
  onShutdown?: () => void
  /** Where to keep the digest (sha256) of the window keys, so they stay valid after a restart. Without it, only in memory. */
  windowsFile?: string | null
  /** A window without a key asked to confirm: the agent opens another one through the entry path. */
  onWindowRequest?: () => void
  /** Folders whose path does not go to the log, besides the home folder (the base folder). */
  roots?: () => (string | undefined)[]
  /** The feed switch `app.videoThumbnails`, read at each window page: on, `img-src` takes the thumbnail host. Without it, off. */
  videoThumbnails?: () => boolean
}

/** Constant-time comparison (gives no hint of the code through the response time). */
export function sameCode(a: string | null | undefined, b: string) {
  if (!a) return false
  const x = Buffer.from(String(a))
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function readCookie(header: string | undefined, name: string): string | null {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim())
      } catch {
        // malformed %: the same as a missing cookie (the window enters again through the entry path)
        return null
      }
    }
  }
  return null
}

/** Where to go back after entering: only paths of this same address. */
export function safeDestination(goTo: string | null) {
  const d = String(goTo || '/')
  // The browser strips TAB, CR and LF from inside the URL: "/\t/evil" would become "//evil". Any control character or space is refused.
  return d.startsWith('/') && !d.startsWith('//') && !d.includes('\\') && !/[\u0000- \u007f]/.test(d) ? d : '/'
}

/**
 * Window keys: keeps only the digest, in the user's file (permission 600). With the secret code, the file also keeps its
 * `fingerprint`: when the code changes (a new generation, a file that could not be read), the keys of the old code
 * stop working, as the cookie does. A file without `fingerprint` is kept and gets one. A file of another format (an
 * older version's) has no `windows`: no key is valid and the windows enter again.
 */
export function createWindows(file: string | null | undefined, token?: string) {
  const fingerprint = token ? createHmac('sha256', token).update('sa-janelas').digest('hex') : null
  let list: string[] = []
  let rewrite = false
  try {
    if (file) {
      const saved = (JSON.parse(readFileSync(file, 'utf8')) || {}) as { windows?: unknown; fingerprint?: unknown }
      const sameCode = !fingerprint || saved.fingerprint === undefined || saved.fingerprint === fingerprint
      list = sameCode && Array.isArray(saved.windows) ? saved.windows.filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)) : []
      rewrite = !!fingerprint && saved.fingerprint !== fingerprint
    }
  } catch {
    list = []
  }
  const write = () => {
    if (!file) return
    try {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
      writeText(file, JSON.stringify(fingerprint ? { windows: list, fingerprint } : { windows: list }) + '\n', { mode: 0o600 })
    } catch {
      // without saving: the key is valid until the agent restarts
    }
  }
  if (rewrite) write()
  const isValid = (key: unknown): key is string => typeof key === 'string' && key.length >= 32 && key.length < 100 && list.includes(summary(key))
  return {
    create(): string {
      const key = randomBytes(32).toString('base64url')
      list = [summary(key), ...list].slice(0, MAX_WINDOWS)
      write()
      return key
    },
    isValid,
    /** "Desconectar as outras janelas": only this valid key stays. Returns how many keys were dropped. */
    keepOnly(key: unknown): number {
      if (!isValid(key)) return 0
      const removed = list.length - 1
      list = [summary(key)]
      write()
      return removed
    },
  }
}

function baseHeaders(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // The YouTube player refuses to play without a referrer (error 153). Only the origin (http://127.0.0.1:port) leaves the
  // computer, and only on requests to other sites; never the path nor the parameters.
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function page(res: ServerResponse, status: number, title: string, text: string) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP })
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;color:#17191c;background:#f3f3f0"><h1 style="font-size:22px">${title}</h1><p>${text}</p></body></html>`)
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, failure) => {
    let size = 0
    let large = false
    const parts: Buffer[] = []
    req.on('data', (p: Buffer) => {
      size += p.length
      if (large) return
      if (size > MAX_BODY) {
        // Does not drop the socket: the rest of the body is read and thrown away, so the 413 reaches the client.
        large = true
        parts.length = 0
        failure(new Error('too-large'))
        return
      }
      parts.push(p)
    })
    req.on('end', () => (large ? undefined : ok(Buffer.concat(parts).toString('utf8'))))
    req.on('error', failure)
  })
}

export function createLocalServer(o: ServerOptions) {
  let server: Server | null = null
  let port = o.port
  let lastWindow = 0
  const entries = new Map<string, number>()
  /** Single-use codes that the window exchanges for its key (they come in the # after entering). */
  const claims = new Map<string, number>()
  const windows = createWindows(o.windowsFile, o.token)
  const cookie = cookieValue(o.token)

  /** Single-use entry code (valid for 2 minutes): it is the one that goes in the URL that opens the window. */
  function newEntryCode() {
    const now = Date.now()
    for (const [c, until] of entries) if (until < now) entries.delete(c)
    const code = randomBytes(24).toString('base64url')
    entries.set(code, now + ENTRY_VALIDITY)
    return code
  }

  function redeemEntryCode(code: string | null) {
    if (!code) return false
    const until = entries.get(code)
    entries.delete(code)
    return !!until && until >= Date.now()
  }
  const hosts = () => new Set([`127.0.0.1:${port}`, `localhost:${port}`])
  const origins = () => new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`])

  /** The terminal and the MCP connector (secret code in Authorization). */
  const fromTerminal = (req: IncomingMessage) => sameCode(/^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''))?.[1], o.token)
  /** The window (the cookie, which is not the secret code) or the terminal. */
  const withCookie = (req: IncomingMessage) => sameCode(readCookie(req.headers.cookie, cookieName(port)), cookie)
  const authenticated = (req: IncomingMessage) => fromTerminal(req) || (withCookie(req) && fromOwnWindow(req))
  /**
   * A cookie has no port scope: another local server, on another port, also receives it. It only counts if the request says it comes
   * from the window itself (Origin of this address or Sec-Fetch-Site: same-origin). Whoever only replays the cookie without that is refused.
   */
  const fromOwnWindow = (req: IncomingMessage) => {
    const origin = req.headers.origin
    return (!!origin && origins().has(origin)) || req.headers['sec-fetch-site'] === 'same-origin'
  }
  /** Only a window opened through the entry path has the key. The cookie alone is never enough. */
  const windowKey = (req: IncomingMessage) => req.headers[WINDOW_HEADER]
  const withWindowKey = (req: IncomingMessage) => windows.isValid(windowKey(req))

  function newClaim() {
    const now = Date.now()
    for (const [c, until] of claims) if (until < now) claims.delete(c)
    const code = randomBytes(24).toString('base64url')
    claims.set(code, now + ENTRY_VALIDITY)
    return code
  }

  /** The API only accepts the window itself (same origin) or a non-browser caller (no Origin), always with the code. */
  function originOk(req: IncomingMessage) {
    const origin = req.headers.origin
    if (origin && !origins().has(origin)) return false
    const site = req.headers['sec-fetch-site']
    return !site || site === 'same-origin' || site === 'none'
  }

  function serveFile(req: IncomingMessage, res: ServerResponse, route: string) {
    if (!o.uiDir) return page(res, 404, 'Specialist Agent', 'A janela do gerenciador não veio neste pacote.')
    const root = resolve(o.uiDir)
    let rel: string
    try {
      rel = decodeURIComponent(route)
    } catch {
      return json(res, 400, { error: 'path' })
    }
    if (rel.includes('\0')) return json(res, 400, { error: 'path' })
    let file = resolve(root, '.' + normalize('/' + rel))
    if (file !== root && !file.startsWith(root + sep)) return json(res, 403, { error: 'path' })
    const isRegularFile = (p: string) => {
      try {
        return statSync(p).isFile()
      } catch {
        return false
      }
    }
    if (!isRegularFile(file)) {
      // Window page (routes without an extension) falls back to index.html.
      if (extname(rel)) return json(res, 404, { error: 'not-found' })
      file = join(root, 'index.html')
      if (!existsSync(file)) return page(res, 404, 'Specialist Agent', 'A janela do gerenciador não veio neste pacote.')
    }
    const ext = extname(file).toLowerCase()
    const cache = rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    const header: Record<string, string> = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': cache }
    if (ext === '.html') header['Content-Security-Policy'] = contentPolicy(o.videoThumbnails?.() === true)
    if (rel === '/sw.js') header['Service-Worker-Allowed'] = '/'
    res.writeHead(200, header)
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  }

  /** The API. */
  async function api(req: IncomingMessage, res: ServerResponse, route: string, query: URLSearchParams) {
    const reply = (status: number, body: unknown) => json(res, status, body)
    if (!originOk(req)) return reply(403, { error: 'origin' })
    if (!authenticated(req)) return reply(401, { error: 'no-session' })
    if (route === ROUTES.events && req.method === 'GET') return o.events.connect(res, o.version, { profiles: query.has(PROFILE_REQUESTS) })
    // The window checks whether the session is still valid (the 401 above already responds when it is not).
    if (route === ROUTES.session && req.method === 'GET') return reply(200, { ok: true })
    if (req.method !== 'POST') return reply(405, { error: 'method' })
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return reply(415, { error: 'content-type' })
    let body: unknown
    try {
      body = JSON.parse((await readBody(req)) || 'null')
    } catch (e) {
      return reply(errorText(e) === 'too-large' ? 413 : 400, { error: 'body' })
    }
    const m = route.startsWith(ROUTES.call) ? /^([A-Za-z]+)$/.exec(route.slice(ROUTES.call.length)) : null
    if (m) {
      const metodo = m[1]!
      if (!o.methods.has(metodo)) return reply(404, { error: 'method' })
      const args = Array.isArray(body) ? body : []
      const languages = String(req.headers['accept-language'] || '')
        .split(',')
        .map((s) => s.split(';')[0]!.trim())
        .filter(Boolean)
      try {
        const value = await o.call(metodo, args, { languages, confirmed: withWindowKey(req), onlyThisWindow: () => windows.keepOnly(windowKey(req)) })
        return reply(200, { ok: true, value: value === undefined ? null : value })
      } catch (e) {
        // A change without the window key: the request became pending for the real window to confirm.
        // "stored" says whether the request really was stored (the window only promises that when it is true).
        if (errorText(e) === 'confirm') return reply(403, { ok: false, error: 'confirm', stored: (e as { stored?: unknown }).stored === true })
        // The team policy of this computer does not let it happen: why, in both languages, with no path (core/team-policy.md R14).
        if (e instanceof Error && e.name === 'PolicyRefused') return reply(403, { ok: false, error: 'policy', reasons: (e as { reasons?: unknown }).reasons })
        // An advanced-use plan without the read-the-warnings check: nothing was created.
        if (errorText(e) === 'warnings') return reply(400, { ok: false, error: 'warnings' })
        // An invalid argument is the caller's error, not the agent's.
        if (e instanceof Error && e.name === 'ArgumentError') {
          o.log.warn('argument refused', { method: metodo, error: errorText(e) })
          return reply(400, { ok: false, error: 'argument' })
        }
        // The cause stays in the log; the caller only receives a generic warning (the message may have user paths).
        o.log.error('call failed', { method: metodo, error: errorTextWithoutPath(e, o.roots?.()), code: (e as NodeJS.ErrnoException)?.code })
        return reply(500, { ok: false, error: 'internal' })
      }
    }
    // The window exchanges the code that came in the URL # for its key (only once, within 2 minutes).
    if (route === ROUTES.window) {
      const code = (body as { code?: unknown })?.code
      const until = typeof code === 'string' ? claims.get(code) : undefined
      if (typeof code === 'string') claims.delete(code)
      if (!until || until < Date.now()) return reply(403, { error: 'window' })
      return reply(200, { key: windows.create() })
    }
    // A window without a key: the agent opens another one through the entry path, where the user confirms.
    // One window at a time: consecutive requests (from a tab without a key, or from whoever only has the cookie) merge into the one that just opened.
    if (route === ROUTES.newWindow) {
      const now = Date.now()
      if (now - lastWindow >= NEW_WINDOW_INTERVAL) {
        lastWindow = now
        o.onWindowRequest?.()
      }
      return reply(200, { ok: true })
    }
    if (route === ROUTES.request) {
      if (body && typeof body === 'object' && ('profile' in body || 'restore' in body)) {
        const r = o.onProfileRequest?.(body)
        return r ? reply(200, { ok: true, window: r.window }) : reply(400, { error: 'profile' })
      }
      const ids = (body as { ids?: unknown })?.ids
      if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((i) => typeof i === 'string' && i.length < 120)) return reply(400, { error: 'ids' })
      o.onRequest?.(ids as string[])
      return reply(200, { ok: true })
    }
    // Opening a new window and shutting down: only the terminal (the secret code), never the cookie.
    if (route === ROUTES.entry || route === ROUTES.shutdown) {
      if (!fromTerminal(req)) return reply(403, { error: 'terminal' })
    }
    if (route === ROUTES.entry) return reply(200, { code: newEntryCode() })
    if (route === ROUTES.shutdown) {
      reply(200, { ok: true })
      setTimeout(() => o.onShutdown?.(), 50)
      return
    }
    return reply(404, { error: 'not-found' })
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    baseHeaders(res)
    const reply = (status: number, body: unknown) => json(res, status, body)
    // The Host goes first: nothing of a request made to another name is read, not even its path.
    if (!hosts().has(String(req.headers.host || '').toLowerCase())) return reply(421, { error: 'host' })
    // Only a path of this address: "//name/x" would be read as another host's, and "//" alone is not a URL at all.
    const target = req.url || '/'
    if (!target.startsWith('/') || target.startsWith('//')) return reply(400, { error: 'path' })
    const url = new URL(target, `http://127.0.0.1:${port}`)
    const route = url.pathname
    if (route === ROUTES.health) return reply(200, { app: 'specialist-agent', version: o.version, pid: process.pid })
    if (route === ROUTES.enter) {
      if (!redeemEntryCode(url.searchParams.get('c'))) {
        o.log.warn('entry refused')
        return page(res, 403, 'Specialist Agent', 'Abra o Specialist Agent pelo atalho do computador ou rode <code>specialist-agent open</code> no terminal.')
      }
      res.setHeader('Set-Cookie', `${cookieName(port)}=${encodeURIComponent(cookie)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`)
      // The code that becomes the window key goes in the #: it stays only in the browser, never in a request nor in the cookie.
      const destination = safeDestination(url.searchParams.get('to')).split('#')[0]
      res.writeHead(302, { Location: `${destination}#${CLAIM_FRAGMENT}=${newClaim()}`, 'Cache-Control': 'no-store' })
      return res.end()
    }
    if (route.startsWith('/api/')) return api(req, res, route, url.searchParams)
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, { error: 'method' })
    return serveFile(req, res, route)
  }
  return {
    get port() {
      return port
    },
    newEntryCode,
    start(): Promise<number> {
      // Port taken (another user, another program): tries the next ones in the range. Port 0 (any free one) does not need to.
      const attempt = (requested: number): Promise<number> =>
        new Promise((ok, failure) => {
          const s = createServer((req, res) => {
            handle(req, res).catch((e) => {
              o.log.error('request failed', { error: errorTextWithoutPath(e, o.roots?.()) })
              if (!res.headersSent) json(res, 500, { error: 'internal' })
              else res.destroy()
            })
          })
          s.keepAliveTimeout = 5000
          s.once('error', failure)
          s.listen(requested, '127.0.0.1', () => {
            s.off('error', failure)
            const a = s.address()
            port = typeof a === 'object' && a ? a.port : requested
            server = s
            ok(port)
          })
        })
      return (async () => {
        const last = o.port === 0 ? 0 : o.port + PORT_RANGE - 1
        for (let p = o.port; ; p++) {
          try {
            return await attempt(p)
          } catch (e) {
            const codigo = (e as NodeJS.ErrnoException)?.code
            // On Windows, a port in a reserved range (Hyper-V, WSL, Docker) or held by another program gives EACCES, not EADDRINUSE.
            const passes = codigo === 'EADDRINUSE' || (codigo === 'EACCES' && process.platform === 'win32')
            if (!passes || p >= last) throw e
            o.log.warn('port busy, trying the next one', { port: p, code: codigo })
          }
        }
      })()
    },
    stop(): Promise<void> {
      o.events.close()
      return new Promise((ok) => {
        if (!server) return ok()
        server.close(() => ok())
        server.closeAllConnections?.()
        server = null
      })
    },
  }
}
