// The local agent: server only on 127.0.0.1 with Host, Origin and secret code, package, update and what it asks of the system.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:http'
import { type Server as NetServer, createServer as createNetServer } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { MAX_PACKAGE, updateLoader, confirmVersion, createSelfUpdate, readAgentFeed, cleanVersions, currentVersion, isBadVersion } from '../../src/agent/update'
import { createSettings } from '../../src/agent/store'
import { TOKEN_GENERATION, lockFile, lockOwner, ensureToken, writeState, readState, clearProcess, takeLock, releaseLock } from '../../src/agent/state'
import { createEvents } from '../../src/agent/events'
import { readProfileRequest } from '../../src/agent/profiles'
import { createLog, errorText, errorTextWithoutPath } from '../../src/agent/log'
import { safePath, extractTgz, sha256, isPackageUrl } from '../../src/agent/agent-package'
import { SignatureError, type checkSignature, type SignatureRequest } from '../../src/agent/signing'
import { validSettings, validTarget } from '../../src/agent/rpc'
import { COOKIE, CSP, PORT_RANGE, createLocalServer, safeDestination, readCookie, sameCode, cookieName, cookieValue } from '../../src/agent/server'
import { createSystem, appBrowsers, windowsDefault, psEncoded, psText, allowedUrl } from '../../src/agent/system'
import type { AppUpdateState } from '../../src/shared/types'
import { removeTree, tempFolder } from '../temp-folder'

const tmp = (p = 'sa-agente-') => tempFolder(p)
const noLog = createLog({ dir: null })

/** .tgz in npm format, to test without depending on the system's tar. */
function createTgz(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = []
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content)
    const header = Buffer.alloc(512)
    header.write(name, 0, 100)
    header.write('0000644\0', 100)
    header.write('0000000\0', 108)
    header.write('0000000\0', 116)
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124)
    header.write('00000000000\0', 136)
    header.write('        ', 148)
    header.write('0', 156)
    header.write('ustar\0', 257)
    header.write('00', 263)
    let sum = 0
    for (const b of header) sum += b
    header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
    blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512))
  }
  blocks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(blocks))
}

/**
 * Request as the browser makes it: the window cookie carries the port in its name and the request says it comes from the window itself
 * (sec-fetch-site). With `raw`, it goes exactly as written (to test whoever replays the cookie outside the browser).
 */
function ask(port: number, route: string, o: { method?: string; headers?: Record<string, string>; body?: string; raw?: boolean } = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  const headers = { ...o.headers }
  if (headers.cookie && !o.raw) {
    headers.cookie = headers.cookie.replace(/(^|; )sa_session=/g, `$1${cookieName(port)}=`)
    headers['sec-fetch-site'] ??= 'same-origin'
  }
  return new Promise((ok, failure) => {
    const req = request({ host: '127.0.0.1', port: port, path: route, method: o.method || 'GET', headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let body = ''
      res.on('data', (p) => (body += p))
      res.on('end', () => ok({ status: res.statusCode || 0, headers: res.headers, body }))
    })
    req.on('error', failure)
    if (o.body) req.write(o.body)
    req.end()
  })
}

describe('agent server', () => {
  const token = 'x'.repeat(43)
  // The secret sits in the folder above the window: it is what a "../" would try to read.
  const base = tmp('sa-ui-')
  const ui = join(base, 'interface')
  mkdirSync(join(ui, 'assets'), { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  writeFileSync(join(ui, 'assets', 'app-123.js'), 'console.log(1)')
  writeFileSync(join(base, 'segredo.txt'), 'não pode sair')
  const events = createEvents()
  const calls: unknown[][] = []
  const requests: string[][] = []
  const server = createLocalServer({
    port: 0,
    token,
    version: '9.9.9',
    uiDir: ui,
    methods: new Set(['boot', 'plan']),
    call: async (method, args, ctx) => (calls.push([method, args, ctx.languages]), { method }),
    events,
    log: noLog,
    onRequest: (ids) => requests.push(ids),
    onProfileRequest: (body) => {
      const r = readProfileRequest(body)
      return r ? { window: events.sendProfile(r) } : null
    },
  })
  let port = 0
  const session = `${COOKIE}=${cookieValue(token)}`
  const json = { 'content-type': 'application/json' }
  beforeAll(async () => {
    port = await server.start()
  })
  afterAll(() => server.stop())

  test('answers only on its own address (Host) and says who it is on /health', async () => {
    const r = await ask(port, '/health')
    expect(r.status).toBe(200)
    expect(JSON.parse(r.body)).toMatchObject({ app: 'specialist-agent', version: '9.9.9' })
    expect((await ask(port, '/health', { headers: { host: 'evil.example' } })).status).toBe(421)
    expect((await ask(port, '/', { headers: { host: `attacker.test:${port}` } })).status).toBe(421)
  })

  // Any page can make the browser send these: "//" is not a URL (it was a 500 with an error in the log each time) and
  // "//name/health" was read as the path of another host.
  test('a target that is not a path of this address gets 400, never 500, and the Host is checked first', async () => {
    for (const route of ['//', '//evil.example/health', '///', '*', 'http://evil.example/health']) {
      expect((await ask(port, route)).status, route).toBe(400)
      expect((await ask(port, route, { headers: { host: 'evil.example' } })).status, route).toBe(421)
    }
  })

  test('enter: single-use code (never the secret code in the URL), HttpOnly SameSite=Strict cookie and goes back only to this address', async () => {
    const requestCode = async () => JSON.parse((await ask(port, '/api/entry', { method: 'POST', headers: { ...json, authorization: `Bearer ${token}` }, body: '{}' })).body).code as string
    const code = await requestCode()
    expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/)
    const r = await ask(port, `/enter?c=${code}&to=${encodeURIComponent('/?install=a')}`)
    expect(r.status).toBe(302)
    expect(r.headers.location).toMatch(/^\/\?install=a#sa-window=[\w-]{32}$/)
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Strict; Path=\//)
    expect(String(r.headers['set-cookie'])).not.toContain(token)
    expect((await ask(port, `/enter?c=${code}`)).status).toBe(403)
    expect((await ask(port, `/enter?c=${server.newEntryCode()}&to=//evil.example`)).headers.location).toMatch(/^\/#sa-window=/)
    expect((await ask(port, `/enter?t=${token}`)).status).toBe(403)
    expect((await ask(port, '/api/entry', { method: 'POST', headers: json, body: '{}' })).status).toBe(401)
  })

  test('the API asks for the code and refuses other sites', async () => {
    const body = JSON.stringify([['superpowers']])
    expect((await ask(port, '/api/call/plan', { method: 'POST', headers: json, body })).status).toBe(401)
    expect((await ask(port, '/api/call/plan', { method: 'POST', headers: { ...json, cookie: session, origin: 'https://evil.example' }, body })).status).toBe(403)
    expect((await ask(port, '/api/call/plan', { method: 'POST', headers: { ...json, cookie: session, 'sec-fetch-site': 'cross-site' }, body })).status).toBe(403)
    expect((await ask(port, '/api/call/plan', { method: 'POST', headers: { cookie: session }, body })).status).toBe(415)
    const ok = await ask(port, '/api/call/plan', { method: 'POST', headers: { ...json, cookie: session, origin: `http://127.0.0.1:${port}`, 'accept-language': 'pt-BR,pt;q=0.9' }, body })
    expect(ok.status).toBe(200)
    expect(JSON.parse(ok.body)).toEqual({ ok: true, value: { method: 'plan' } })
    expect(calls.at(-1)).toEqual(['plan', [['superpowers']], ['pt-BR', 'pt']])
    expect((await ask(port, '/api/call/apagarTudo', { method: 'POST', headers: { ...json, cookie: session }, body })).status).toBe(404)
  })

  test('the terminal and the MCP connector use the code in Authorization', async () => {
    const r = await ask(port, '/api/request', { method: 'POST', headers: { ...json, authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: ['context7'] }) })
    expect(r.status).toBe(200)
    expect(requests.at(-1)).toEqual(['context7'])
    expect((await ask(port, '/api/request', { method: 'POST', headers: { ...json, authorization: 'Bearer errado' }, body: '{"ids":["a"]}' })).status).toBe(401)
  })

  // A profile request reaches only the windows that say they show it, and nothing is kept (core/profile-requests.md R1, R2).
  test('a profile request goes to a window that shows it, and the answer says whether there is one', async () => {
    const send = async (body: unknown) => {
      const r = await ask(port, '/api/request', { method: 'POST', headers: { ...json, authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
      return { status: r.status, body: JSON.parse(r.body) }
    }
    const open = (query: string) => {
      let text = ''
      const req = request({ host: '127.0.0.1', port, path: `/api/events${query}`, headers: { host: `127.0.0.1:${port}`, cookie: `${cookieName(port)}=${cookieValue(token)}`, 'sec-fetch-site': 'same-origin' } }, (res) => res.on('data', (p) => (text += p)))
      req.on('error', () => {})
      req.end()
      return { text: () => text, close: () => req.destroy() }
    }
    const profile = { profile: { id: 'video', ai: 'claude' } }
    const count = requests.length
    const old = open('')
    await expect.poll(old.text).toContain('event: ready')
    expect(await send(profile)).toEqual({ status: 200, body: { ok: true, window: false } })
    const shows = open('?profile-requests=1')
    await expect.poll(shows.text).toContain('event: ready')
    expect(shows.text()).not.toContain('profileRequest')
    expect(await send(profile)).toEqual({ status: 200, body: { ok: true, window: true } })
    expect(await send({ restore: { ai: 'claude' } })).toEqual({ status: 200, body: { ok: true, window: true } })
    await expect.poll(shows.text).toContain(`event: profileRequest\ndata: ${JSON.stringify(profile)}\n\nevent: profileRequest\ndata: {"restore":{"ai":"claude"}}`)
    expect(old.text()).not.toContain('profileRequest')
    for (const bad of [{ profile: null }, { profile: { id: 'video' } }, { profile: { id: '../x', ai: 'claude' } }, { profile: { id: 'video', ai: 'other' } }, { profile: { id: 'video', ai: 'claude', path: '/x' } }, { restore: {} }, { restore: { ai: 'claude' }, profile: profile.profile }, { ids: ['context7'], ...profile }])
      expect(await send(bad), JSON.stringify(bad)).toEqual({ status: 400, body: { error: 'profile' } })
    expect(requests.length).toBe(count)
    shows.close()
    await expect.poll(async () => (await send(profile)).body.window).toBe(false)
    old.close()
  })

  test('the window comes with a CSP without outside frames, and nothing leaves its folder', async () => {
    const r = await ask(port, '/instalados')
    expect(r.status).toBe(200)
    expect(r.body).toContain('janela')
    expect(r.headers['content-security-policy']).toBe(CSP)
    expect(CSP).toContain("frame-ancestors 'none'")
    expect(r.headers['x-frame-options']).toBe('DENY')
    expect((await ask(port, '/assets/app-123.js')).headers['cache-control']).toContain('immutable')
    for (const c of ['/../segredo.txt', '/%2e%2e/segredo.txt', '/assets/../../segredo.txt', '/assets/%2e%2e%2f%2e%2e%2fsegredo.txt', '/..%5csegredo.txt']) {
      const x = await ask(port, c)
      expect(x.body).not.toContain('não pode sair')
    }
    expect((await ask(port, '/nao-existe.js')).status).toBe(404)
  })

  test('events arrive by SSE for whoever has the session', async () => {
    const received = await new Promise<string>((ok) => {
      const req = request({ host: '127.0.0.1', port: port, path: '/api/events', headers: { host: `127.0.0.1:${port}`, cookie: `${cookieName(port)}=${cookieValue(token)}`, 'sec-fetch-site': 'same-origin' } }, (res) => {
        let t = ''
        res.on('data', (p) => {
          t += p
          if (t.includes('event: job')) {
            req.destroy()
            ok(t)
          }
        })
        setTimeout(() => events.emit('job', { id: 'j1' } as never), 50)
      })
      req.end()
    })
    expect(received).toContain('event: ready')
    expect(received).toContain('"version":"9.9.9"')
    expect(received).toContain('data: {"id":"j1"}')
  })

  test('server parts', () => {
    expect(sameCode('abc', 'abc')).toBe(true)
    expect(sameCode('abd', 'abc')).toBe(false)
    expect(sameCode(null, 'abc')).toBe(false)
    expect(readCookie(`a=1; ${COOKIE}=xyz; b=2`, COOKIE)).toBe('xyz')
    // A cookie with a malformed % counts as missing (R12).
    expect(readCookie(`${COOKIE}=%E0%A4%A`, COOKIE)).toBeNull()
    expect(readCookie(`a=%; ${COOKIE}=ok`, COOKIE)).toBe('ok')
    expect(safeDestination('/\\evil')).toBe('/')
    expect(safeDestination('https://evil')).toBe('/')
    expect(safeDestination('/packs')).toBe('/packs')
    // The browser strips TAB, CR and LF from the URL: "/\t/evil.example" would become "//evil.example" (#130).
    for (const bad of ['/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/ /evil.example', '/\u0000/x', '/\u007f/x']) expect([bad, safeDestination(bad)]).toEqual([bad, '/'])
    expect(safeDestination('/?install=a,b')).toBe('/?install=a,b')
  })
})

describe('malformed cookie (R12)', () => {
  test('sa_session with a % that decodeURIComponent refuses gives 401 no-session, never 500, and the log records no failure', async () => {
    const dir = tmp('sa-log-')
    const server = createLocalServer({ port: 0, token: 'x'.repeat(43), version: '9.9.9', uiDir: null, methods: new Set(['plan']), call: async () => ({}), events: createEvents(), log: createLog({ dir }) })
    const port = await server.start()
    try {
      for (const bad of [`${COOKIE}=%E0%A4%A`, `${COOKIE}=%`, `a=1; ${COOKIE}=%zz`]) {
        const r = await ask(port, '/api/call/plan', { method: 'POST', headers: { 'content-type': 'application/json', cookie: bad }, body: '[]' })
        expect([bad, r.status, JSON.parse(r.body).error]).toEqual([bad, 401, 'no-session'])
      }
      // The window comes in again through /enter, which writes the right cookie.
      const code = server.newEntryCode()
      const entered = await ask(port, `/enter?c=${code}`, { headers: { cookie: `${COOKIE}=%E0%A4%A` } })
      expect(entered.status).toBe(302)
      expect(String(entered.headers['set-cookie'])).toContain(cookieName(port) + '=')
      const log = existsSync(join(dir, 'agent.log')) ? readFileSync(join(dir, 'agent.log'), 'utf8') : ''
      expect(log).not.toContain('request failed')
    } finally {
      await server.stop()
    }
  })
})

describe('an open dialog does not block the agent (R9)', () => {
  test('picking a folder and sending to the trash wait for the system program, and the other calls and /health answer first', async () => {
    const waiting = new Map<string, (r: { status: number | null; stdout: string }) => void>()
    let deleted = false
    const target = 'C:\\Users\\a\\pasta velha'
    // The fake run only ends when the test says so: like the Windows dialog open in front of the user.
    const run = (_cmd: string, args: string[]) => new Promise<{ status: number | null; stdout: string }>((end) => waiting.set(args[0] === '-STA' ? 'pasta' : 'trash', end))
    const system = createSystem({ os: 'win', env: {}, home: tmp(), ownTrash: tmp(), run, exists: (p) => p === target && !deleted, isFolder: () => true })
    const token = 'x'.repeat(43)
    const server = createLocalServer({
      port: 0,
      token,
      version: '9.9.9',
      uiDir: null,
      methods: new Set(['pickFolder', 'trash', 'plan']),
      call: async (method) => (method === 'pickFolder' ? system.pickFolder('C:\\base', 'Escolha') : method === 'trash' ? system.trash(target) : { ok: 1 }),
      events: createEvents(),
      log: noLog,
    })
    const port = await server.start()
    const header = { 'content-type': 'application/json', cookie: `${COOKIE}=${cookieValue(token)}` }
    try {
      const folder = ask(port, '/api/call/pickFolder', { method: 'POST', headers: header, body: '[]' })
      const junk = ask(port, '/api/call/trash', { method: 'POST', headers: header, body: '[]' })
      let responded = 0
      void folder.then(() => responded++)
      void junk.then(() => responded++)
      while (waiting.size < 2) await new Promise((r) => setTimeout(r, 5))
      // Both dialogs are open: the agent still answers.
      expect((await ask(port, '/health')).status).toBe(200)
      expect((await ask(port, '/api/call/plan', { method: 'POST', headers: header, body: '[]' })).status).toBe(200)
      expect(responded).toBe(0)
      // The user picks the folder and the trash finishes.
      deleted = true
      waiting.get('pasta')!({ status: 0, stdout: 'C:\\nova\r\n' })
      waiting.get('trash')!({ status: 0, stdout: '' })
      expect(JSON.parse((await folder).body).value).toBe('C:\\nova')
      expect(JSON.parse((await junk).body).value).toBe(true)
    } finally {
      await server.stop()
    }
  })
})

describe('agent state', () => {
  test('replaces the secret code of an earlier generation and keeps the rest of the file', () => {
    const f = join(tmp(), 'agent.json')
    const old = 'a'.repeat(43)
    writeFileSync(f, JSON.stringify({ token: old, port: 47821, version: '3.2.0' }))
    const fresh = ensureToken(f)
    expect(fresh).not.toBe(old)
    expect(readState(f)).toMatchObject({ token: fresh, generation: TOKEN_GENERATION, port: 47821, version: '3.2.0' })
    expect(ensureToken(f)).toBe(fresh)
  })

  test('a file an older version saved (Portuguese keys) gets a new secret code and keeps none of its old keys', () => {
    const f = join(tmp(), 'agent.json')
    const old = 'b'.repeat(43)
    writeFileSync(f, JSON.stringify({ token: old, geracao: TOKEN_GENERATION, porta: 47821, versao: '3.2.0', iniciadoEm: '2026-12-01T10:00:00.000Z' }))
    expect(readState(f)).toEqual({ token: old })
    const fresh = ensureToken(f)
    expect(fresh).not.toBe(old)
    expect(JSON.parse(readFileSync(f, 'utf8'))).toEqual({ token: fresh, generation: TOKEN_GENERATION })
  })

  test('256-bit secret code, stored for the user only', () => {
    const f = join(tmp(), 'agent.json')
    const t = ensureToken(f)
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(ensureToken(f)).toBe(t)
    if (process.platform !== 'win32') expect(statSync(f).mode & 0o777).toBe(0o600)
    writeState(f, { port: 47821, pid: 123 })
    expect(readState(f)).toMatchObject({ token: t, port: 47821, pid: 123 })
    clearProcess(f, 999)
    expect(readState(f)?.pid).toBe(123)
    clearProcess(f, 123)
    expect(readState(f)?.pid).toBeUndefined()
  })
})

describe('agent package', () => {
  test('opens the npm .tgz and refuses paths outside it', () => {
    const d = tmp()
    expect(extractTgz(createTgz({ 'package/dist/a.mjs': 'ok', 'package/package.json': '{}' }), d)).toHaveLength(2)
    expect(readFileSync(join(d, 'package', 'dist', 'a.mjs'), 'utf8')).toBe('ok')
    expect(() => extractTgz(createTgz({ '../fora.txt': 'x' }), tmp())).toThrow('unexpected path')
    expect(safePath('/etc/passwd')).toBeNull()
    expect(safePath('C:/Windows/x')).toBeNull()
    expect(safePath('package/../../x')).toBeNull()
  })

  test('only downloads from this repository Releases: Howlks/specialist-gerenciador or the old name (transition)', () => {
    expect(isPackageUrl('https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz')).toBe(true)
    expect(isPackageUrl('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz')).toBe(true)
    // Howlks/specialist-agent is another repository now: never accepted.
    expect(isPackageUrl('https://github.com/Howlks/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/HerbertJulio/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/Howlks/outro/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/Howlks-falso/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/howlks/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(isPackageUrl('http://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/extra/a.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/a.zip')).toBe(false)
    // fetch turns `\` into `/` and resolves `..`: this would download from Howlks/specialist-agent.
    expect(isPackageUrl('https://github.com/Howlks/specialist-gerenciador/releases/download/..\\..\\..\\..\\Howlks\\specialist-agent\\releases\\download\\v1.0.0/specialist-agent-1.0.0.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/Howlks/specialist-gerenciador/releases/download/%2e%2e/specialist-agent-3.3.0.tgz')).toBe(false)
    expect(isPackageUrl('https://github.com/outra/coisa/releases/download/v1/a.tgz')).toBe(false)
    expect(isPackageUrl('https://evil.example/Howlks/specialist-gerenciador/releases/download/v1/a.tgz')).toBe(false)
  })
})

describe('agent update', () => {
  const pkg = createTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"3.3.0"}' })
  const url = 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz'
  const feed = (hash: string) => ({ app: { version: '3.3.0', agent: { url, sha256: hash } } })
  // The package here is made up, so nobody signed it: these tests pass their own check. Without it, the 404 below is a refusal.
  const signed = async () => undefined
  const fakeFetch = (hash: string) =>
    (async (u: string) => (String(u).endsWith('.sigstore.json') ? new Response('', { status: 404 }) : String(u).endsWith('app.json') ? new Response(JSON.stringify(feed(hash))) : new Response(pkg, { headers: { 'content-length': String(pkg.length) } }))) as unknown as typeof fetch

  test('reads the site feed and drops what is not from the Releases', () => {
    expect(readAgentFeed(feed('a'.repeat(64)))).toEqual({ version: '3.3.0', url, sha256: 'a'.repeat(64) })
    expect(readAgentFeed(feed('curto'))).toBeNull()
    expect(readAgentFeed({ app: { version: '3.3.0', agent: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } })).toBeNull()
  })

  test('downloads, checks the sha256, stores it alongside and only then points the loader and restarts', async () => {
    const dir = tmp()
    const states: AppUpdateState[] = []
    let restarted = 0
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => false, fetch: fakeFetch(sha256(pkg)), emit: (s) => states.push(s), log: noLog, restart: () => restarted++ })
    expect((await a.check()).status).toBe('available')
    expect((await a.download()).status).toBe('ready')
    expect(existsSync(join(dir, 'versions', '3.3.0', 'dist', 'specialist-agent.mjs'))).toBe(true)
    expect(a.install()).toBe(true)
    expect(currentVersion(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(restarted).toBe(1)
  })

  test('a downloaded version that left the disk is not installed: current.json stays and the download is offered again (R10)', async () => {
    const dir = tmp()
    let restarted = 0
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => false, fetch: fakeFetch(sha256(pkg)), emit: () => undefined, log: noLog, restart: () => restarted++ })
    await a.check()
    expect((await a.download()).status).toBe('ready')
    const before = existsSync(join(dir, 'current.json')) ? readFileSync(join(dir, 'current.json'), 'utf8') : null
    removeTree(join(dir, 'versions', '3.3.0'))
    expect(a.install()).toBe(false)
    expect(existsSync(join(dir, 'current.json')) ? readFileSync(join(dir, 'current.json'), 'utf8') : null).toBe(before)
    expect(a.get()).toMatchObject({ status: 'available', percent: null })
    await new Promise((r) => setTimeout(r, 400))
    expect(restarted).toBe(0)
    expect(isBadVersion(dir, '3.3.0')).toBe(false)
    // "Baixar" again brings it back.
    expect((await a.download()).status).toBe('ready')
  })

  test('with "auto-update" and nobody using it, switches version on its own; with a window open, waits', async () => {
    const dir = tmp()
    let free = false
    let restarted = 0
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => true, canRestart: () => free, fetch: fakeFetch(sha256(pkg)), emit: () => undefined, log: noLog, restart: () => restarted++ })
    await a.check()
    await new Promise((r) => setTimeout(r, 50))
    expect(a.get().status).toBe('ready')
    expect(currentVersion(dir)).not.toBe('3.3.0')
    free = true
    expect(a.maybeInstall()).toBe(true)
    expect(currentVersion(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(restarted).toBe(1)
  })

  test('two searches at the same time download the package only once', async () => {
    const dir = tmp()
    let downloaded = 0
    const slow = (async (u: string) => {
      if (String(u).endsWith('app.json')) {
        await new Promise((r) => setTimeout(r, 30))
        return new Response(JSON.stringify(feed(sha256(pkg))))
      }
      if (String(u).endsWith('.sigstore.json')) return new Response('', { status: 404 })
      downloaded++
      await new Promise((r) => setTimeout(r, 30))
      return new Response(pkg)
    }) as unknown as typeof fetch
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => true, fetch: slow, emit: () => undefined, log: noLog, restart: () => undefined })
    await Promise.all([a.check(), a.check()])
    await new Promise((r) => setTimeout(r, 200))
    expect(downloaded).toBe(1)
    expect(a.get().status).toBe('ready')
    expect(existsSync(join(dir, 'versions', '3.3.0', 'dist', 'specialist-agent.mjs'))).toBe(true)
  })

  test('a package that does not match the sha256 does not get in', async () => {
    const dir = tmp()
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => false, fetch: fakeFetch('b'.repeat(64)), emit: () => undefined, log: noLog, restart: () => undefined })
    await a.check()
    expect((await a.download()).status).toBe('error')
    expect(existsSync(join(dir, 'versions', '3.3.0'))).toBe(false)
    expect(a.install()).toBe(false)
  })

  test('the signature: a good one goes on, a missing, wrong or unchecked one installs nothing and says why (agent-self-update R18 to R20)', async () => {
    const attempt = async (signature?: typeof checkSignature) => {
      const dir = tmp()
      const warnings: string[] = []
      const a = base(dir, fakeFetch(sha256(pkg)), { signature, log: { ...noLog, warn: (m) => void warnings.push(m) } })
      await a.check()
      return { state: await a.download(), inside: existsSync(join(dir, 'versions', '3.3.0')), again: await a.check(), installed: a.install(), warnings }
    }
    let asked: SignatureRequest | null = null
    const good = await attempt(async (r) => void (asked = r))
    expect(good.state).toMatchObject({ status: 'ready' })
    expect(asked).toMatchObject({ url, sha256: sha256(pkg) })
    expect(good.warnings).toEqual([])
    // The real check, with a Release that has no signature file.
    const missing = await attempt(undefined)
    expect(missing.state).toMatchObject({ status: 'error', failure: 'signature', version: '3.3.0' })
    expect([missing.inside, missing.installed]).toEqual([false, false])
    for (const [code, failure] of [['invalid', 'signature'], ['unchecked', 'signature-unchecked']] as const) {
      const r = await attempt(async () => {
        throw new SignatureError(code, 'x')
      })
      expect(r.state).toMatchObject({ status: 'error', failure, version: '3.3.0' })
      expect(r.inside).toBe(false)
      expect(r.installed).toBe(false)
      // Nobody is stuck: the next check offers the version again.
      expect(r.again).toMatchObject({ status: 'available', version: '3.3.0' })
    }
  })

  test('running outside the installation, it only notifies', async () => {
    const a = createSelfUpdate({ signature: signed, version: '3.2.0', dir: null, auto: () => true, fetch: fakeFetch(sha256(pkg)), emit: () => undefined, log: noLog, restart: () => undefined })
    expect(await a.check()).toMatchObject({ status: 'available', manual: true })
    expect((await a.download()).status).toBe('available')
  })

  const base = (dir: string | null, fetchFn: typeof fetch, extra: Partial<Parameters<typeof createSelfUpdate>[0]> = {}) =>
    createSelfUpdate({ signature: signed, version: '3.2.0', dir, auto: () => false, fetch: fetchFn, emit: () => undefined, log: noLog, restart: () => undefined, ...extra })

  test('a search that fails (network, HTTP error, invalid feed) becomes an error, not "up to date"', async () => {
    const dir = tmp()
    const network = (async () => {
      throw new Error('sem rede')
    }) as unknown as typeof fetch
    expect(await base(dir, network).check()).toMatchObject({ status: 'error', failure: 'check' })
    const http = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch
    expect(await base(dir, http).check()).toMatchObject({ status: 'error', failure: 'check' })
    const invalid = (async () => new Response('{"app":{}}')) as unknown as typeof fetch
    expect(await base(dir, invalid).check()).toMatchObject({ status: 'error', failure: 'check' })
    // good feed with no new version is still "latest"
    expect((await createSelfUpdate({ version: '3.3.0', dir, auto: () => false, fetch: fakeFetch(sha256(pkg)), emit: () => undefined, log: noLog, restart: () => undefined }).check()).status).toBe('latest')
  })

  test('SA_NO_NET: searching does not go to the network', async () => {
    let called = 0
    const f = (async () => (called++, new Response('{}'))) as unknown as typeof fetch
    process.env.SA_NO_NET = '1'
    try {
      await base(tmp(), f).check()
    } finally {
      delete process.env.SA_NO_NET
    }
    expect(called).toBe(0)
  })

  test('a download with more bytes than the cap is cut before the sha256', async () => {
    const dir = tmp()
    const full = (async (u: string) => {
      if (String(u).endsWith('app.json')) return new Response(JSON.stringify(feed(sha256(pkg))))
      let sent = 0
      const body = new ReadableStream<Uint8Array>({
        pull(c) {
          sent += 40 * 1024 * 1024
          c.enqueue(new Uint8Array(40 * 1024 * 1024))
          if (sent > 1024 * 1024 * 1024) c.close()
        },
      })
      return new Response(body)
    }) as unknown as typeof fetch
    const a = base(dir, full)
    await a.check()
    expect(await a.download()).toMatchObject({ status: 'error', failure: 'download' })
    expect(existsSync(join(dir, 'versions', '3.3.0'))).toBe(false)
    // content-length already above the ceiling: rejects without reading the body
    const declared = (async (u: string) => (String(u).endsWith('app.json') ? new Response(JSON.stringify(feed(sha256(pkg)))) : new Response(pkg, { headers: { 'content-length': String(MAX_PACKAGE + 1) } }))) as unknown as typeof fetch
    const b = base(dir, declared)
    await b.check()
    expect(await b.download()).toMatchObject({ status: 'error', failure: 'download' })
  })

  test('with a job in the queue, install is refused and nothing is written', async () => {
    const dir = tmp()
    let busy = true
    let restarted = 0
    const a = base(dir, fakeFetch(sha256(pkg)), { busy: () => busy, restart: () => restarted++ })
    await a.check()
    await a.download()
    expect(a.install()).toBe(false)
    expect(a.get()).toMatchObject({ status: 'ready', failure: 'queue' })
    expect(currentVersion(dir)).toBeNull()
    busy = false
    expect(a.install()).toBe(true)
    expect(currentVersion(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(restarted).toBe(1)
  })

  test('a job that starts in the 300 ms before the restart cancels the switch and restores current.json', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'current.json'), '{"version":"3.2.0"}\n')
    let busy = false
    let restarted = 0
    const a = base(dir, fakeFetch(sha256(pkg)), { busy: () => busy, restart: () => restarted++ })
    await a.check()
    await a.download()
    expect(a.install()).toBe(true)
    busy = true
    await new Promise((r) => setTimeout(r, 400))
    expect(restarted).toBe(0)
    expect(currentVersion(dir)).toBe('3.2.0')
    expect(a.get().failure).toBe('queue')
  })

  test('a version the loader abandoned stays marked and is not offered again', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'current.json'), '{"version":"3.2.0","failed":["3.3.0"]}\n')
    const a = base(dir, fakeFetch(sha256(pkg)), { auto: () => true })
    expect((await a.check()).status).toBe('latest')
    expect(isBadVersion(dir, '3.3.0')).toBe(true)
    expect(isBadVersion(dir, '3.4.0')).toBe(false)
    // the screen does not say "you are on the newest": it warns that this version did not open here
    expect(a.get()).toMatchObject({ status: 'latest', version: '3.3.0', failure: 'bad' })
  })

  test('the queue failure goes away when the queue empties', async () => {
    const dir = tmp()
    let busy = true
    const a = base(dir, fakeFetch(sha256(pkg)), { busy: () => busy })
    await a.check()
    await a.download()
    expect(a.install()).toBe(false)
    expect(a.get().failure).toBe('queue')
    busy = false
    expect(a.get().failure).toBeNull()
  })

  test('cancelling the switch without an earlier current.json leaves the version in use, without proof', async () => {
    const dir = tmp()
    let busy = false
    const a = base(dir, fakeFetch(sha256(pkg)), { busy: () => busy })
    await a.check()
    await a.download()
    expect(a.install()).toBe(true)
    busy = true
    await new Promise((r) => setTimeout(r, 400))
    expect(JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8'))).toEqual({ version: '3.2.0' })
  })

  test('the agent rewrites the old loader, but only where it already exists', () => {
    const dir = tmp()
    expect(updateLoader(dir, 'novo')).toBe(false)
    expect(existsSync(join(dir, 'start.mjs'))).toBe(false)
    writeFileSync(join(dir, 'start.mjs'), 'antigo')
    expect(updateLoader(dir, 'novo')).toBe(true)
    expect(readFileSync(join(dir, 'start.mjs'), 'utf8')).toBe('novo')
    expect(updateLoader(dir, 'novo')).toBe(false)
  })

  test('the version that started confirms and removes the proof; the bad mark stays', () => {
    const dir = tmp()
    writeFileSync(join(dir, 'current.json'), '{"version":"3.3.0","previous":"3.2.0","proof":1,"proofAt":1,"failed":["3.1.0"]}\n')
    confirmVersion(dir, '3.2.0')
    expect(JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8')).proof).toBe(1)
    confirmVersion(dir, '3.3.0')
    expect(JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8'))).toEqual({ version: '3.3.0', previous: '3.2.0', failed: ['3.1.0'] })
  })

  test('auto-update comes off, but what the person saved counts', () => {
    const file = join(tmp(), 'ajustes.json')
    expect(createSettings({ settingsFile: file }).get().autoUpdate).toBe(false)
    writeFileSync(file, '{"autoUpdate":true}')
    expect(createSettings({ settingsFile: file }).get().autoUpdate).toBe(true)
  })

  test('keeps only the version in use and the previous one', () => {
    const dir = tmp()
    for (const v of ['3.0.0', '3.1.0', '3.2.0', '3.3.0']) mkdirSync(join(dir, 'versions', v), { recursive: true })
    cleanVersions(dir, '3.2.0')
    expect(['3.0.0', '3.1.0', '3.2.0', '3.3.0'].filter((v) => existsSync(join(dir, 'versions', v)))).toEqual(['3.1.0', '3.2.0'])
  })
})

describe('what the agent asks of the system', () => {
  test('opens only web addresses, without going through a shell', () => {
    const called: [string, string[]][] = []
    const s = createSystem({ os: 'win', env: {}, home: 'C:\\U', ownTrash: 'C:\\L', spawn: (c, a) => (called.push([c, a]), { on: () => undefined, unref: () => undefined }), run: async () => ({ status: 1, stdout: '' }), exists: () => false })
    expect(s.openUrl('https://specialistagent.com.br/?a=1&b=2')).toBe(true)
    expect(called[0]).toEqual(['rundll32.exe', ['url.dll,FileProtocolHandler', 'https://specialistagent.com.br/?a=1&b=2']])
    expect(s.openUrl('file:///C:/Windows/System32/calc.exe')).toBe(false)
    expect(s.openUrl('javascript:alert(1)')).toBe(false)
    expect(allowedUrl('ms-settings:appsfeatures', 'win')).toBe('ms-settings:appsfeatures')
    expect(allowedUrl('ms-settings:appsfeatures', 'mac')).toBeNull()
  })

  test('app window in the default Windows browser when it is Chrome, Edge or Brave', async () => {
    expect(await windowsDefault(async () => ({ status: 0, stdout: '    ProgId    REG_SZ    ChromeHTML\r\n' }))).toBe('chrome')
    expect(await windowsDefault(async () => ({ status: 0, stdout: '    ProgId    REG_SZ    FirefoxURL-308046B0AF4A39CB\r\n' }))).toBe('outro')
    const called: string[] = []
    const edge = appBrowsers('win', {}, 'C:\\U').find((n) => n.name === 'edge')!.path
    const s = createSystem({ os: 'win', env: {}, home: 'C:\\U', ownTrash: 'C:\\L', spawn: (c, a) => (called.push(c, ...a), { on: () => undefined, unref: () => undefined }), run: async () => ({ status: 0, stdout: 'ProgId    REG_SZ    FirefoxURL' }), exists: (p) => p === edge })
    expect(await s.openWindow('http://127.0.0.1:47821/')).toBe(true)
    expect(called).toEqual([edge, '--app=http://127.0.0.1:47821/', '--window-size=1280,840'])
  })

  test('opening the folder of a program shows the file, without running the program', () => {
    const called: [string, string[]][] = []
    const system = (os: 'win' | 'mac' | 'linux') =>
      createSystem({ os, env: {}, home: '/u', ownTrash: '/l', spawn: (c, a) => (called.push([c, a]), { on: () => undefined, unref: () => undefined }), exists: () => true, isFolder: (p) => !p.endsWith('.exe') && p !== '/usr/bin/ollama' })
    expect(system('win').openFolder('C:\\P\\Ollama\\ollama.exe')).toBe(true)
    expect(system('win').openFolder('C:\\P\\Ollama')).toBe(true)
    expect(system('mac').openFolder('/Applications/LM Studio.app')).toBe(true)
    expect(system('linux').openFolder('/usr/bin/ollama')).toBe(true)
    expect(called).toEqual([
      ['explorer.exe', ['/select,C:\\P\\Ollama\\ollama.exe']],
      ['explorer.exe', ['C:\\P\\Ollama']],
      ['open', ['-R', '/Applications/LM Studio.app']],
      ['xdg-open', ['/usr/bin']],
    ])
  })

  /** The curly single quotes that PowerShell also accepts to open and close text. */
  const CURLY_QUOTES = [0x2018, 0x2019, 0x201a, 0x201b].map((code) => String.fromCharCode(code))

  test('safe text for PowerShell', () => {
    expect(psText("C:\\Users\\D'Ávila")).toBe("'C:\\Users\\D''Ávila'")
    // Each single quote that would close the text is doubled by itself, the straight one and the four curly ones.
    for (const quote of CURLY_QUOTES) expect(psText(`C:\\Users\\D${quote}Angelo`)).toBe(`'C:\\Users\\D${quote}${quote}Angelo'`)
    expect(psText(`'${CURLY_QUOTES.join('')}`)).toBe(`'''${CURLY_QUOTES.map((a) => a + a).join('')}'`)
  })

  test.skipIf(process.platform !== 'win32')('text with any of the five single quotes comes back the same from real PowerShell', () => {
    const quotes = ["'", ...CURLY_QUOTES]
    const texts = [...quotes.map((a) => `C:\\Users\\D${a}Angelo\\.specialist-agent\\bin`), `${quotes.join('')}${quotes.join('')}`, `${CURLY_QUOTES[1]}começo e fim${CURLY_QUOTES[0]}`]
    const script = ["$ProgressPreference = 'SilentlyContinue'", '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false', ...texts.map((t) => `[Console]::Out.WriteLine(${psText(t)})`)].join('\n')
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', psEncoded(script)], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(texts)
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
  }, 90000)
})

describe('what the window can change', () => {
  test('settings: only the known ones and with valid values', () => {
    expect(validSettings({ theme: 'dark', lang: 'xx', notify: 'sim', lastCheck: 'agora', bridge: true, __proto__: { x: 1 } })).toEqual({ theme: 'dark' })
  })
  test('open: one target at a time', () => {
    expect(validTarget({ url: 'https://a.b' })).toEqual({ url: 'https://a.b' })
    expect(() => validTarget({ comando: 'rm -rf /' })).toThrow()
  })
})

describe('log', () => {
  test('one JSON line per event, without the code', () => {
    const dir = tmp()
    const log = createLog({ dir, now: () => new Date('2026-11-02T10:00:00Z') })
    log.info('agent up', { port: 47821 })
    const line = JSON.parse(readFileSync(join(dir, 'agent.log'), 'utf8').trim())
    expect(line).toMatchObject({ ts: '2026-11-02T10:00:00.000Z', level: 'info', service: 'specialist-agent', message: 'agent up', port: 47821 })
  })

  test('an extra field with the name of a fixed field is dropped: it does not forge the message nor the level (R2)', () => {
    const dir = tmp()
    createLog({ dir }).info('x', { message: 'y', level: 'error', pid: 1, ts: 'yesterday', service: 'other', port: 1 })
    const line = JSON.parse(readFileSync(join(dir, 'agent.log'), 'utf8').trim())
    expect(line).toMatchObject({ level: 'info', service: 'specialist-agent', pid: process.pid, message: 'x', port: 1 })
    expect(line.ts).not.toBe('ontem')
    expect(Object.keys(line)).toEqual(['ts', 'level', 'service', 'pid', 'message', 'port'])
  })

  test('the logs folder is only the user\'s (700) and the file 600, on Mac and Linux (R1)', (t) => {
    if (process.platform === 'win32') return t.skip() // the mode does not apply on Windows
    const dir = join(tmp(), 'logs')
    createLog({ dir }).info('x')
    expect(statSync(dir).mode & 0o777).toBe(0o700)
    expect(statSync(join(dir, 'agent.log')).mode & 0o777).toBe(0o600)
  })

  test('over 1 MB with a rotation that cannot rename (agent.log.1 is a folder): the file is emptied instead of growing (R4)', () => {
    const dir = tmp()
    const file = join(dir, 'agent.log')
    writeFileSync(file, 'x'.repeat(1024 * 1024 + 10))
    mkdirSync(file + '.1')
    writeFileSync(join(file + '.1', 'dentro.txt'), 'x')
    const log = createLog({ dir })
    log.info('depois')
    const text = readFileSync(file, 'utf8')
    expect(Buffer.byteLength(text)).toBeLessThan(1024)
    expect(JSON.parse(text.trim()).message).toBe('depois')
    // And a normal rotation still renames.
    const other = tmp()
    writeFileSync(join(other, 'agent.log'), 'y'.repeat(1024 * 1024 + 10))
    createLog({ dir: other }).info('nova')
    expect(statSync(join(other, 'agent.log.1')).size).toBe(1024 * 1024 + 10)
    expect(statSync(join(other, 'agent.log')).size).toBeLessThan(1024)
  })

  test('the error text for the log has neither the piece of the file JSON.parse quotes nor the paths under the home, Claude Code and base folders (R9)', () => {
    let parse: unknown
    try {
      JSON.parse('{"token":segredo-123}')
    } catch (e) {
      parse = e
    }
    expect(errorText(parse)).toContain('segredo')
    expect(errorTextWithoutPath(parse)).toBe('invalid JSON')
    // Wrapped by the read before rewriting, with the path: neither the piece nor the path is left.
    const file = join(homedir(), '.claude', 'settings.json')
    const wrapped = new Error(`O JSON de ${file} não é válido (${(parse as Error).message}). Não mudei nada nele.`)
    expect(errorTextWithoutPath(wrapped)).not.toContain('segredo')
    expect(errorTextWithoutPath(wrapped)).not.toContain(homedir())
    expect(errorTextWithoutPath(wrapped)).toMatch(/^O JSON de ~/)
    const base = join(tmp(), 'Modelos')
    expect(errorTextWithoutPath(new Error(`EPERM: operation not permitted, mkdir '${join(base, 'comfyui')}'`), [base])).toBe(`EPERM: operation not permitted, mkdir '${join('~', 'comfyui')}'`)
  })
})

/** Takes PORT_RANGE consecutive ports of 127.0.0.1 and returns the first (or null, with no free range on this machine). */
async function occupyRange(): Promise<{ base: number; release: () => void } | null> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const probe = createNetServer()
    const base = await new Promise<number>((ok) => probe.listen(0, '127.0.0.1', () => ok((probe.address() as { port: number }).port)))
    await new Promise((ok) => probe.close(ok))
    const doneItems: NetServer[] = []
    let passed = true
    for (let i = 0; i < PORT_RANGE && passed; i++) {
      const s = createNetServer()
      passed = await new Promise<boolean>((ok) => {
        s.once('error', () => ok(false))
        s.listen(base + i, '127.0.0.1', () => ok(true))
      })
      if (passed) doneItems.push(s)
      else s.close()
    }
    if (passed) return { base, release: () => doneItems.forEach((s) => s.close()) }
    doneItems.forEach((s) => s.close())
  }
  return null
}

describe('server: new window, errors, large body and ports (#130)', () => {
  const token = 'y'.repeat(43)
  const json = { 'content-type': 'application/json' }
  const session = (port: number) => `${cookieName(port)}=${cookieValue(token)}`
  let windows = 0
  let error: Error = new Error('x')
  const dir = tmp('sa-log130-')
  const server = createLocalServer({
    port: 0,
    token,
    version: '9.9.9',
    uiDir: null,
    methods: new Set(['quebra']),
    call: async () => {
      throw error
    },
    events: createEvents(),
    log: createLog({ dir }),
    onWindowRequest: () => void windows++,
  })
  let port = 0
  beforeAll(async () => {
    port = await server.start()
  })
  afterAll(() => server.stop())

  test('a repeated cookie without saying it is from the window (no Origin or Sec-Fetch-Site) is refused; a cookie from another port too', async () => {
    const raw = { method: 'POST', body: '[]', raw: true }
    expect((await ask(port, '/api/call/quebra', { ...raw, headers: { ...json, cookie: session(port) } })).status).toBe(401)
    expect((await ask(port, '/api/call/quebra', { ...raw, headers: { ...json, cookie: session(port + 1), 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
    expect((await ask(port, '/api/call/quebra', { ...raw, headers: { ...json, cookie: `${COOKIE}=${cookieValue(token)}`, 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
    // With the window's own Origin, it gets past the entry door (the fake call breaks: 500).
    expect((await ask(port, '/api/call/quebra', { ...raw, headers: { ...json, cookie: session(port), origin: `http://127.0.0.1:${port}` } })).status).toBe(500)
  })

  test('/api/new-window merges back-to-back requests: a single window', async () => {
    windows = 0
    for (let i = 0; i < 5; i++) {
      const r = await ask(port, '/api/new-window', { method: 'POST', headers: { ...json, cookie: session(port) }, body: '{}' })
      expect(r.status).toBe(200)
    }
    expect(windows).toBe(1)
  })

  test('call failure: the response body has neither the message nor the path; the cause goes to the log without the folder path', async () => {
    const home = tmp('sa-casa-')
    error = Object.assign(new Error(`EACCES: permission denied, open '${join(home, 'segredo.json')}'`), { code: 'EACCES' })
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      const r = await ask(port, '/api/call/quebra', { method: 'POST', headers: { ...json, cookie: session(port) }, body: '[]' })
      expect(r.status).toBe(500)
      expect(JSON.parse(r.body)).toEqual({ ok: false, error: 'internal' })
      expect(r.body).not.toContain('EACCES')
      const log = readFileSync(join(dir, 'agent.log'), 'utf8')
      expect(log).toContain('call failed')
      expect(log).toContain('EACCES')
      expect(log).not.toContain(home)
      expect(log).toContain('~')
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
  })

  test('call failure with a JSON.parse error: the log has the failure, not the piece of the text read (R9, R10)', async () => {
    try {
      JSON.parse('{"refreshToken":abc-segredo}')
    } catch (e) {
      error = e as Error
    }
    const r = await ask(port, '/api/call/quebra', { method: 'POST', headers: { ...json, cookie: session(port) }, body: '[]' })
    expect(JSON.parse(r.body)).toEqual({ ok: false, error: 'internal' })
    const last = JSON.parse(readFileSync(join(dir, 'agent.log'), 'utf8').trim().split('\n').at(-1)!)
    expect(last).toMatchObject({ level: 'error', message: 'call failed', method: 'quebra', error: 'invalid JSON' })
    expect(JSON.stringify(last)).not.toContain('segredo')
  })

  test('an invalid argument is 400 (the caller\'s error), not 500, and is not logged as an agent failure', async () => {
    const { ArgumentError } = await import('../../src/agent/rpc')
    error = new ArgumentError('list')
    const r = await ask(port, '/api/call/quebra', { method: 'POST', headers: { ...json, cookie: session(port) }, body: '[]' })
    expect(r.status).toBe(400)
    expect(JSON.parse(r.body)).toEqual({ ok: false, error: 'argument' })
    const lines = readFileSync(join(dir, 'agent.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(lines.at(-1)).toMatchObject({ level: 'warn', message: 'argument refused' })
  })

  test('a body over 1 MB answers 413 (the connection is not dropped first)', async () => {
    const r = await ask(port, '/api/call/quebra', { method: 'POST', headers: { ...json, cookie: session(port) }, body: JSON.stringify(['x'.repeat(2 * 1024 * 1024)]) })
    expect(r.status).toBe(413)
    expect(JSON.parse(r.body)).toEqual({ error: 'body' })
  })

  test('requested port busy: the agent starts on the next one and the cookie carries the port that worked', async () => {
    const occupant = createNetServer()
    const free = await new Promise<number>((ok) => occupant.listen(0, '127.0.0.1', () => ok((occupant.address() as { port: number }).port)))
    const other = createLocalServer({ port: free, token, version: '9.9.9', uiDir: null, methods: new Set(), call: async () => null, events: createEvents(), log: noLog })
    try {
      const p = await other.start()
      expect(p).toBeGreaterThan(free)
      expect(p).toBeLessThan(free + PORT_RANGE)
      expect(other.port).toBe(p)
      // Answers on the new port (the Host matches it) and the cookie it hands out carries its name.
      expect((await ask(p, '/health')).status).toBe(200)
      const e = await ask(p, `/enter?c=${other.newEntryCode()}`)
      expect(String(e.headers['set-cookie'])).toContain(`${cookieName(p)}=`)
    } finally {
      await other.stop()
      occupant.close()
    }
  })

  test('/api/session: 401 without a session, 200 with the window session', async () => {
    expect((await ask(port, '/api/session')).status).toBe(401)
    expect((await ask(port, '/api/session', { headers: { cookie: session(port), 'sec-fetch-site': 'same-origin' }, raw: true })).status).toBe(200)
  })

  test('whole range busy: fails with EADDRINUSE', async (t) => {
    const range = await occupyRange()
    if (!range) return t.skip() // no free range on this machine: shows up as skipped, not as passed
    const other = createLocalServer({ port: range.base, token, version: '9.9.9', uiDir: null, methods: new Set(), call: async () => null, events: createEvents(), log: noLog })
    try {
      await expect(other.start()).rejects.toMatchObject({ code: 'EADDRINUSE' })
    } finally {
      range.release()
    }
  })
})

describe('an agent that does not start says the cause in the log (#130)', () => {
  /** Runs with SA_HOME in a temporary folder. */
  async function withHome<T>(fn: (home: string) => Promise<T>): Promise<T> {
    const home = tmp('sa-casa130-')
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      return await fn(home)
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
  }

  test('failure before listen (agent.json that cannot be written): goes to agent.log and the lock is released', async () => {
    await withHome(async (home) => {
      const state = join(home, '.specialist-agent', 'agent.json')
      mkdirSync(state, { recursive: true }) // a folder in place of the file: ensureToken cannot write
      const { startAgent } = await import('../../src/agent/start')
      await expect(startAgent({ version: '9.9.9', distDir: home, port: 0 })).rejects.toThrow()
      const log = readFileSync(join(home, '.specialist-agent', 'logs', 'agent.log'), 'utf8')
      expect(log).toContain('the agent did not start')
      expect(existsSync(lockFile(state))).toBe(false)
    })
  })

  test('one agent per user: with the lock held by a live process, the second does not start (not even on another port)', async () => {
    await withHome(async (home) => {
      const state = join(home, '.specialist-agent', 'agent.json')
      mkdirSync(join(home, '.specialist-agent'), { recursive: true })
      writeFileSync(lockFile(state), String(process.ppid))
      const { startAgent } = await import('../../src/agent/start')
      await expect(startAgent({ version: '9.9.9', distDir: home, port: 0 })).rejects.toMatchObject({ code: 'AGENTE_JA_NO_AR', pid: process.ppid })
      // The other one's lock is still its own.
      expect(readFileSync(lockFile(state), 'utf8')).toBe(String(process.ppid))
    })
  })

  test('lock: a live owner holds it; a dead one\'s is taken over; releasing only removes your own', () => {
    const state = join(tmp('sa-trava-'), 'agent.json')
    expect(takeLock(state, 111111)).toBeNull()
    expect(lockOwner(state)).toBeNull() // 111111 does not exist: stale lock
    expect(takeLock(state, process.pid)).toBeNull() // takes the stale one
    expect(takeLock(state, 222222)).toBe(process.pid) // live owner holds it
    releaseLock(state, 222222)
    expect(lockOwner(state)).toBe(process.pid)
    releaseLock(state, process.pid)
    expect(existsSync(lockFile(state))).toBe(false)
  })

  test('busy port range: startAgent rejects and agent.log has the reason', async (t) => {
    const range = await occupyRange()
    if (!range) return t.skip()
    const home = tmp('sa-casa130-')
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      const { startAgent } = await import('../../src/agent/start')
      await expect(startAgent({ version: '9.9.9', distDir: home, port: range.base })).rejects.toMatchObject({ code: 'EADDRINUSE' })
      const log = readFileSync(join(home, '.specialist-agent', 'logs', 'agent.log'), 'utf8')
      expect(log).toContain('the agent did not start')
      expect(log).toContain('EADDRINUSE')
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
      range.release()
    }
  })
})
