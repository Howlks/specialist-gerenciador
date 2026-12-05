// The agent log (log.md): the write to disk, the copy to stderr, the 300-character cut, and no secret code or token in it.
import { readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createEvents } from '../../src/agent/events'
import { createLog, errorText, errorTextWithoutPath } from '../../src/agent/log'
import { createLocalServer, cookieName, cookieValue } from '../../src/agent/server'
import { tempFolder } from '../temp-folder'

const lines = (dir: string) =>
  readFileSync(join(dir, 'agente.log'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l) as Record<string, unknown>)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('writing (log.md R1, R2, R5, R6)', () => {
  test('each event is appended to agente.log as its own JSON line, in order', () => {
    const dir = join(tempFolder('sa-log-'), 'logs')
    const log = createLog({ dir })
    log.info('agent up', { port: 1 })
    log.warn('entry refused')
    log.error('call failed', { method: 'x', error: 'boom' })
    expect(lines(dir).map((l) => [l.level, l.message])).toEqual([
      ['info', 'agent up'],
      ['warn', 'entry refused'],
      ['error', 'call failed'],
    ])
    // A new log over the same folder (an agent restart) keeps adding to the file.
    createLog({ dir }).info('stopping')
    expect(lines(dir)).toHaveLength(4)
  })

  test('with the console on, each line also goes to stderr, before the write and even when the file cannot be written', () => {
    const out: string[] = []
    vi.spyOn(process.stderr, 'write').mockImplementation(((chunk: unknown) => {
      out.push(String(chunk))
      return true
    }) as never)
    // The logs "folder" is a file: nothing can be written there, and the agent goes on (R5).
    const blocked = join(tempFolder('sa-log-'), 'logs')
    writeFileSync(blocked, 'not a folder')
    const log = createLog({ dir: blocked, console: true })
    expect(() => log.error('the agent did not start', { code: 'EADDRINUSE' })).not.toThrow()
    const ours = () => out.filter((l) => l.includes('"service":"specialist-agent"'))
    expect(ours()).toHaveLength(1)
    expect(JSON.parse(ours()[0]!)).toMatchObject({ level: 'error', message: 'the agent did not start', code: 'EADDRINUSE' })
    // Without the console, nothing goes to stderr.
    const dir = tempFolder('sa-log-')
    createLog({ dir }).info('quiet')
    expect(ours()).toHaveLength(1)
    expect(lines(dir)[0]).toMatchObject({ message: 'quiet' })
  })

  test('with no folder at all, logging does nothing and never throws', () => {
    expect(() => createLog({ dir: null }).error('x', { error: 'y' })).not.toThrow()
  })
})

describe('the 300-character cut (log.md R7)', () => {
  test('error texts are cut at 300 characters, without the stack', () => {
    const long = new Error('E'.repeat(1000))
    expect(errorText(long)).toBe('E'.repeat(300))
    expect(errorText('plain text '.repeat(50))).toHaveLength(300)
    expect(errorTextWithoutPath(long)).toBe('E'.repeat(300))
    expect(errorText(long)).not.toContain('at ')
  })

  test('the paths become ~ before the cut, so the cut never leaves half of a path', () => {
    const root = join(tempFolder('sa-log-raiz-'), 'Base')
    const text = errorTextWithoutPath(new Error(`${'x'.repeat(290)} ${join(root, 'a', 'b')}`), [root])
    expect(text.length).toBeLessThanOrEqual(300)
    expect(text).not.toContain(root.slice(0, 5))
    expect(text.endsWith(join('~', 'a', 'b'))).toBe(true)
  })
})

/** A request as the window or the terminal makes it. */
function ask(port: number, route: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<number> {
  return new Promise((ok, fail) => {
    const req = request({ host: '127.0.0.1', port, path: route, method: o.method || 'GET', headers: { host: `127.0.0.1:${port}`, ...o.headers } }, (res) => {
      res.resume()
      res.on('end', () => ok(res.statusCode || 0))
    })
    req.on('error', fail)
    if (o.body) req.write(o.body)
    req.end()
  })
}

describe('no secret code and no token in the log (log.md R9)', () => {
  test('wrong codes, a code in the URL, a session cookie, a Bearer token and a failing call leave no secret in agente.log', async () => {
    const token = 'S3cr3t-' + 'k'.repeat(36)
    const accountToken = 'ya29.account-token-' + 'z'.repeat(20)
    const dir = tempFolder('sa-log-segredo-')
    const server = createLocalServer({
      port: 0,
      token,
      version: '9.9.9',
      uiDir: null,
      methods: new Set(['breaks']),
      call: async () => {
        // A failing call whose message carries a token read from a file, as JSON.parse quotes it.
        JSON.parse(`{"refreshToken":${accountToken}}`)
      },
      events: createEvents(),
      log: createLog({ dir }),
    })
    const port = await server.start()
    try {
      const json = { 'content-type': 'application/json' }
      const session = `${cookieName(port)}=${cookieValue(token)}`
      expect(await ask(port, `/enter?t=${token}`)).toBe(403)
      expect(await ask(port, '/api/entry', { method: 'POST', headers: { ...json, authorization: `Bearer ${token}x` }, body: '{}' })).toBe(401)
      expect(await ask(port, '/api/entry', { method: 'POST', headers: { ...json, authorization: `Bearer ${accountToken}` }, body: '{}' })).toBe(401)
      expect(await ask(port, '/api/call/breaks', { method: 'POST', headers: { ...json, cookie: session, 'sec-fetch-site': 'same-origin' }, body: '[]' })).toBe(500)
      expect(await ask(port, '/api/call/breaks', { method: 'POST', headers: { ...json, cookie: `${cookieName(port)}=${'w'.repeat(43)}`, 'sec-fetch-site': 'same-origin' }, body: '[]' })).toBe(401)
      const text = readFileSync(join(dir, 'agente.log'), 'utf8')
      expect(text).toContain('call failed')
      for (const secret of [token, cookieValue(token), accountToken, 'account-token']) expect(text).not.toContain(secret)
    } finally {
      server.stop()
    }
  })
})
