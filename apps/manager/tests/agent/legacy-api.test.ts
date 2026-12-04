// The 3.2.0 names of the agent API (planned/english-names.md, P2): the exact table, that each old path answers as 3.2.0 did,
// that the English paths answer only in English, and that no other source file names the old ones.
// Real server and calls, with a fake call handler and temporary folders.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createEvents } from '../../src/agent/events'
import {
  LEGACY_CALL,
  LEGACY_COOKIE,
  LEGACY_ERRORS,
  LEGACY_EVENTS,
  LEGACY_KEYS,
  LEGACY_PATHS,
  LEGACY_QUERY,
  LEGACY_WINDOW_HEADER,
  currentPath,
  entryAddress,
  fromLegacy,
  legacyPath,
  toLegacy,
} from '../../src/agent/legacy-api'
import { createLog } from '../../src/agent/log'
import { COOKIE, WINDOW_HEADER, createLocalServer, cookieValue } from '../../src/agent/server'
import { CLAIM_FRAGMENT, READY_EVENT, ROUTES } from '../../src/shared/routes'
import { tempFolder } from '../temp-folder'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')

describe('the 3.2.0 API names', () => {
  test('the table is exactly the 3.2.0 one, and every English path but the call prefix has one old name', () => {
    expect(LEGACY_PATHS).toEqual({
      '/saude': '/health',
      '/entrar': '/enter',
      '/api/eventos': '/api/events',
      '/api/sessao': '/api/session',
      '/api/janela': '/api/window',
      '/api/nova-janela': '/api/new-window',
      '/api/pedido': '/api/request',
      '/api/entrada': '/api/entry',
      '/api/desligar': '/api/shutdown',
    })
    expect(LEGACY_CALL).toBe('/api/chamar/')
    expect(LEGACY_KEYS).toEqual({ value: 'valor', error: 'erro', stored: 'guardado', code: 'codigo', key: 'janela', version: 'versao' })
    expect(LEGACY_ERRORS).toEqual({
      origin: 'origem',
      'no-session': 'sem-sessao',
      method: 'metodo',
      'content-type': 'tipo',
      body: 'corpo',
      confirm: 'confirmar',
      warnings: 'avisos',
      argument: 'argumento',
      internal: 'interno',
      window: 'janela',
      'not-found': 'nao-achei',
      path: 'caminho',
    })
    expect(LEGACY_QUERY).toEqual({ to: 'ir' })
    expect(LEGACY_EVENTS).toEqual({ ready: 'pronto' })
    expect([LEGACY_WINDOW_HEADER, LEGACY_COOKIE]).toEqual(['x-sa-janela', 'sa_sessao'])
    const english = Object.values(ROUTES).filter((r) => r !== ROUTES.call)
    expect(Object.values(LEGACY_PATHS).sort()).toEqual([...english].sort())
    for (const r of english) expect(currentPath(legacyPath(r)!)).toBe(r)
  })

  test('paths go both ways; anything else, inherited names included, has no other name', () => {
    expect(currentPath('/saude')).toBe('/health')
    expect(currentPath('/api/chamar/scan')).toBe('/api/call/scan')
    expect(legacyPath('/api/call/scan')).toBe('/api/chamar/scan')
    expect(legacyPath('/health')).toBe('/saude')
    for (const p of ['/health', '/api/call/scan', '/', '/api/other', '__proto__', 'constructor', 'toString', '/api/chamar']) expect(currentPath(p)).toBeNull()
    for (const p of ['/', '/api/other', '/saude', '__proto__', 'constructor']) expect(legacyPath(p)).toBeNull()
  })

  test('the entry address: English for this agent, the old path and parameter for a 3.2.0 one', () => {
    expect(entryAddress('http://127.0.0.1:1', 'abc', '/?install=a b')).toBe('http://127.0.0.1:1/enter?c=abc&to=%2F%3Finstall%3Da%20b')
    expect(entryAddress('http://127.0.0.1:1', 'abc', '/', true)).toBe('http://127.0.0.1:1/entrar?c=abc&ir=%2F')
  })

  test('replies and bodies: only the top-level keys and the error code change; the value is never touched', () => {
    expect(toLegacy({ ok: false, error: 'confirm', stored: true })).toEqual({ ok: false, erro: 'confirmar', guardado: true })
    expect(toLegacy({ error: 'ids' })).toEqual({ erro: 'ids' })
    expect(toLegacy({ key: 'k', code: 'c', version: '1' })).toEqual({ janela: 'k', codigo: 'c', versao: '1' })
    const value = { error: 'confirm', key: 1, nested: { version: 2 } }
    expect(toLegacy({ ok: true, value })).toEqual({ ok: true, valor: value })
    expect(fromLegacy({ ok: false, erro: 'nao-achei', guardado: false })).toEqual({ ok: false, error: 'not-found', stored: false })
    expect(fromLegacy({ app: 'specialist-agent', versao: '3.2.0', pid: 1 })).toEqual({ app: 'specialist-agent', version: '3.2.0', pid: 1 })
    for (const x of [null, undefined, 'x', 1, [{ erro: 'x' }]]) expect(fromLegacy(x)).toEqual(x)
    // A crafted key does not reach any prototype.
    const crafted = fromLegacy(JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}')) as Record<string, unknown>
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.getPrototypeOf(crafted)).toBe(Object.prototype)
  })
})

/** Request as the browser or the terminal makes it. */
function ask(port: number, route: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((ok, failure) => {
    const req = request({ host: '127.0.0.1', port, path: route, method: o.method || 'GET', headers: { host: `127.0.0.1:${port}`, ...o.headers } }, (res) => {
      let body = ''
      res.on('data', (p) => (body += p))
      res.on('end', () => ok({ status: res.statusCode || 0, headers: res.headers, body }))
    })
    req.on('error', failure)
    if (o.body) req.write(o.body)
    req.end()
  })
}

/** The first event of an events connection, read until the first blank line. */
function firstEvent(port: number, route: string, cookie: string): Promise<string> {
  return new Promise((ok, failure) => {
    const req = request({ host: '127.0.0.1', port, path: route, headers: { host: `127.0.0.1:${port}`, cookie, 'sec-fetch-site': 'same-origin' } }, (res) => {
      let text = ''
      res.on('data', (p) => {
        text += p
        const m = /event: [^\n]+\ndata: [^\n]+\n\n/.exec(text)
        if (m) {
          ok(m[0])
          req.destroy()
        }
      })
    })
    req.on('error', (e) => (/aborted|socket hang up/.test(String(e)) ? undefined : failure(e)))
    req.end()
  })
}

describe('a 3.2.0 window or terminal talks to this agent', () => {
  const token = 't'.repeat(43)
  const ui = join(tempFolder('sa-legacy-'), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>window</title>')
  const requested: string[][] = []
  let shutDown = 0
  const chamar = async (method: string, args: unknown[], ctx: { confirmado: boolean }) => {
    if (method === 'install' && !ctx.confirmado) throw Object.assign(new Error('confirm'), { guardado: true })
    if (method === 'bad') throw Object.assign(new Error('x'), { name: 'ErroArgumento' })
    if (method === 'boom') throw new Error('boom')
    return { method, args, error: 'kept', key: 'kept' }
  }
  const server = createLocalServer({
    porta: 0,
    token,
    versao: '9.9.9',
    uiDir: ui,
    metodos: new Set(['scan', 'install', 'bad', 'boom']),
    chamar,
    eventos: createEvents(),
    log: createLog({ dir: null }),
    arquivoJanelas: null,
    aoPedido: (ids) => void requested.push(ids),
    aoDesligar: () => void shutDown++,
  })
  let port = 0
  const json = { 'content-type': 'application/json' }
  const terminal = { ...json, authorization: `Bearer ${token}` }
  const oldCookie = () => `${LEGACY_COOKIE}_${port}=${cookieValue(token)}`
  const newCookie = () => `${COOKIE}_${port}=${cookieValue(token)}`
  const browser = (cookie: string) => ({ ...json, cookie, 'sec-fetch-site': 'same-origin' })

  beforeAll(async () => {
    port = await server.iniciar()
  })
  afterAll(() => server.parar())

  test('health: the old path answers with the old key, the English path with the English one', async () => {
    expect(JSON.parse((await ask(port, '/saude')).body)).toEqual({ app: 'specialist-agent', versao: '9.9.9', pid: process.pid })
    expect(JSON.parse((await ask(port, '/health')).body)).toEqual({ app: 'specialist-agent', version: '9.9.9', pid: process.pid })
  })

  test('the 3.2.0 terminal: entry code under codigo, the old entry path and parameter, request and shutdown', async () => {
    const entry = await ask(port, '/api/entrada', { method: 'POST', headers: terminal, body: '{}' })
    const { codigo } = JSON.parse(entry.body)
    expect(typeof codigo).toBe('string')
    const r = await ask(port, `/entrar?c=${codigo}&ir=${encodeURIComponent('/?instalar=ollama')}`)
    expect(r.status).toBe(302)
    // The window this agent serves is the current one: it reads the current fragment.
    expect(String(r.headers.location)).toMatch(new RegExp(`^/\\?instalar=ollama#${CLAIM_FRAGMENT}=[\\w-]+$`))
    const cookies = r.headers['set-cookie'] as string[]
    expect(cookies[0]).toMatch(new RegExp(`^${COOKIE}_${port}=`))
    expect(cookies[1]).toBe(`${LEGACY_COOKIE}_${port}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`)
    expect((await ask(port, '/api/pedido', { method: 'POST', headers: terminal, body: JSON.stringify({ ids: ['ollama'] }) })).status).toBe(200)
    expect(requested.at(-1)).toEqual(['ollama'])
    expect(JSON.parse((await ask(port, '/api/pedido', { method: 'POST', headers: terminal, body: '{}' })).body)).toEqual({ erro: 'ids' })
    expect(JSON.parse((await ask(port, '/api/desligar', { method: 'POST', headers: browser(oldCookie()), body: '{}' })).body)).toEqual({ erro: 'terminal' })
    expect((await ask(port, '/api/desligar', { method: 'POST', headers: terminal, body: '{}' })).status).toBe(200)
    await new Promise((r) => setTimeout(r, 100))
    expect(shutDown).toBe(1)
  })

  test('the 3.2.0 window: old cookie, old window key header, calls, replies and error codes as 3.2.0 wrote them', async () => {
    const { codigo } = JSON.parse((await ask(port, '/api/entrada', { method: 'POST', headers: terminal, body: '{}' })).body)
    const claim = /#sa-window=([\w-]+)$/.exec(String((await ask(port, `/entrar?c=${codigo}&ir=/`)).headers.location))![1]
    expect((await ask(port, '/api/sessao', { headers: browser(oldCookie()) })).status).toBe(200)
    expect(JSON.parse((await ask(port, '/api/sessao', { headers: { host: `127.0.0.1:${port}` } })).body)).toEqual({ erro: 'sem-sessao' })
    const w = JSON.parse((await ask(port, '/api/janela', { method: 'POST', headers: browser(oldCookie()), body: JSON.stringify({ codigo: claim }) })).body)
    expect(Object.keys(w)).toEqual(['janela'])
    expect(JSON.parse((await ask(port, '/api/janela', { method: 'POST', headers: browser(oldCookie()), body: JSON.stringify({ codigo: claim }) })).body)).toEqual({ erro: 'janela' })

    const call = (method: string, extra: Record<string, string> = {}) => ask(port, `/api/chamar/${method}`, { method: 'POST', headers: { ...browser(oldCookie()), ...extra }, body: '[1]' })
    // The value comes as it is, under valor: its own keys are not renamed.
    expect(JSON.parse((await call('scan')).body)).toEqual({ ok: true, valor: { method: 'scan', args: [1], error: 'kept', key: 'kept' } })
    expect(JSON.parse((await call('install')).body)).toEqual({ ok: false, erro: 'confirmar', guardado: true })
    expect((await call('install', { [LEGACY_WINDOW_HEADER]: w.janela })).status).toBe(200)
    expect(JSON.parse((await call('bad')).body)).toEqual({ ok: false, erro: 'argumento' })
    expect(JSON.parse((await call('boom')).body)).toEqual({ ok: false, erro: 'interno' })
    expect(JSON.parse((await call('nope')).body)).toEqual({ erro: 'metodo' })
    expect(JSON.parse((await ask(port, '/api/chamar/scan', { method: 'POST', headers: { ...browser(oldCookie()), 'content-type': 'text/plain' }, body: '[]' })).body)).toEqual({ erro: 'tipo' })
    expect(JSON.parse((await ask(port, '/api/chamar/scan', { method: 'POST', headers: browser(oldCookie()), body: '{' })).body)).toEqual({ erro: 'corpo' })
    expect(JSON.parse((await ask(port, '/api/chamar/scan', { method: 'POST', headers: { ...browser(oldCookie()), origin: 'https://evil.example' }, body: '[]' })).body)).toEqual({ erro: 'origem' })
    expect((await ask(port, '/api/nova-janela', { method: 'POST', headers: browser(oldCookie()), body: '{}' })).status).toBe(200)
    // The ready event keeps its old name and key, so an open 3.2.0 window reloads into the current one.
    expect(await firstEvent(port, '/api/eventos', oldCookie())).toBe(`event: ${LEGACY_EVENTS.ready}\ndata: {"versao":"9.9.9"}\n\n`)
  })

  test('the English paths answer only in English, with the current cookie and header', async () => {
    const { code } = JSON.parse((await ask(port, '/api/entry', { method: 'POST', headers: terminal, body: '{}' })).body)
    const r = await ask(port, `/enter?c=${code}&to=/`)
    const claim = new RegExp(`#${CLAIM_FRAGMENT}=([\\w-]+)$`).exec(String(r.headers.location))![1]
    const { key } = JSON.parse((await ask(port, '/api/window', { method: 'POST', headers: browser(newCookie()), body: JSON.stringify({ code: claim }) })).body)
    const call = (method: string, extra: Record<string, string> = {}) => ask(port, `/api/call/${method}`, { method: 'POST', headers: { ...browser(newCookie()), ...extra }, body: '[]' })
    expect(JSON.parse((await call('install')).body)).toEqual({ ok: false, error: 'confirm', stored: true })
    expect(JSON.parse((await call('install', { [WINDOW_HEADER]: key })).body)).toMatchObject({ ok: true, value: { method: 'install' } })
    expect(JSON.parse((await call('boom')).body)).toEqual({ ok: false, error: 'internal' })
    expect(JSON.parse((await ask(port, '/api/nothing', { method: 'POST', headers: browser(newCookie()), body: '{}' })).body)).toEqual({ error: 'not-found' })
    // An old path segment after an English prefix is not an old path.
    expect(JSON.parse((await ask(port, '/api/call/chamar', { method: 'POST', headers: browser(newCookie()), body: '[]' })).body)).toEqual({ error: 'method' })
    expect(await firstEvent(port, '/api/events', newCookie())).toBe(`event: ${READY_EVENT}\ndata: {"version":"9.9.9"}\n\n`)
    // The old parameter on the English path is not read: the window goes to the start.
    const { code: again } = JSON.parse((await ask(port, '/api/entry', { method: 'POST', headers: terminal, body: '{}' })).body)
    expect(String((await ask(port, `/enter?c=${again}&ir=/x`)).headers.location)).toMatch(new RegExp(`^/#${CLAIM_FRAGMENT}=`))
  })
})

describe('the old API names stay hidden', () => {
  test('no source file, script or user doc names them, except legacy-api.ts and the service worker', () => {
    // The service worker cannot import: it lists the old entry and health paths so it never caches them.
    const ALLOWED = new Set(['apps/manager/src/agent/legacy-api.ts', 'apps/manager/src/interface/public/sw.js'])
    const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^docs\/APP\.md$/
    const OLD = /(?:^|[^\w-])\/(?:saude|entrar)\b|\/api\/(?:eventos|sessao|janela|nova-janela|pedido|entrada|desligar|chamar)\b|x-sa-janela|\bsa_sessao\b|addEventListener\(\s*['"]pronto['"]/i
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && !ALLOWED.has(f) && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => OLD.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})
