// Open, stop and remove with a fake agent up (#124). Only local network, temporary folder and SA_HOME.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openManager, askAgent } from '../src/agent/open.ts'
import { agentPaths } from '../src/agent/paths.ts'
import { agentFromState, callAgent, health, postAgent, shutDown, waitForAgent } from '../src/agent/process.ts'
import { cmdAgent } from '../src/commands/agent.ts'
import { tempFolder } from './temp-folder.ts'

const TOKEN = 'x'.repeat(40)
const servers: Server[] = []
afterEach(() => {
  for (const s of servers.splice(0)) s.close()
})

/** The Authorization headers the fake agents received (who gets the secret code). */
const authorizations: string[] = []

/** The pid of the fake agents and of the state: a live process (this one), as a real agent's is while it answers. */
const PID = process.pid

/** Fake agent: answers /health and ignores /api/shutdown (does not stop). */
function fakeAgent(version: string, port = 0, pid = PID): Promise<number> {
  return new Promise((ok, error) => {
    const s = createServer((req, res) => {
      res.setHeader('content-type', 'application/json')
      if (req.headers.authorization) authorizations.push(String(req.headers.authorization))
      if (req.url === '/health') res.end(JSON.stringify({ app: 'specialist-agent', version, pid }))
      else res.end('{}')
    })
    s.once('error', error)
    s.listen(port, '127.0.0.1', () => {
      servers.push(s)
      ok((s.address() as AddressInfo).port)
    })
  })
}

/** The paths a fake 3.2.0 agent received. */
const oldPaths: string[] = []

/**
 * Fake 3.2.0 agent: it knows only the old paths and keys. GET of an unknown path gets its window page (HTML), POST of an
 * unknown /api path gets 404 `{ erro: 'nao-achei' }`, as the real one did.
 */
function fakeOldAgent(pid = PID): Promise<number> {
  return new Promise((ok, error) => {
    const s = createServer((req, res) => {
      oldPaths.push(`${req.method} ${req.url}`)
      const json = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(body))
      }
      if (req.method === 'GET' && req.url === '/saude') return json(200, { app: 'specialist-agent', versao: '3.2.0', pid })
      if (req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/html' })
        return res.end('<!doctype html><title>Specialist Agent</title>')
      }
      if (req.url === '/api/entrada') return json(200, { codigo: 'old-code' })
      if (req.url === '/api/pedido') return json(200, { ok: true })
      if (req.url === '/api/chamar/x') return json(500, { ok: false, erro: 'interno' })
      json(404, { erro: 'nao-achei' })
    })
    s.once('error', error)
    s.listen(0, '127.0.0.1', () => {
      servers.push(s)
      ok((s.address() as AddressInfo).port)
    })
  })
}

function fakeHome(porta: number, withToken = true) {
  const home = tempFolder('sa-cli-abrir-')
  const c = agentPaths('linux', home)
  mkdirSync(c.agent, { recursive: true })
  writeFileSync(c.launcher, '// x')
  writeFileSync(c.current, '{"version":"2.0.0"}')
  writeFileSync(c.state, JSON.stringify(withToken ? { token: TOKEN, port: porta, pid: PID } : { port: porta, pid: PID }))
  return { home, c }
}

const opening = (c: ReturnType<typeof agentPaths>, dist: string) => ({ os: 'linux' as const, c, dist, version: '2.0.0', goTo: '/', window: false, noInstall: false, say: () => undefined, run: () => ({ status: 0, stdout: '', stderr: '' }) })

const pkg = (version: string) => {
  const pkg = tempFolder('sa-pkg-')
  mkdirSync(join(pkg, 'dist', 'interface'), { recursive: true })
  writeFileSync(join(pkg, 'dist', 'interface', 'index.html'), '')
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ version: version }))
  return join(pkg, 'dist')
}

describe('open with an old agent running', () => {
  it('without the session code, or if the agent does not shut down, it does not count as open', async () => {
    const port = await fakeAgent('1.0.0')
    const dist = pkg('2.0.0')
    expect(await openManager(opening(fakeHome(port).c, dist))).toEqual({ ok: false, reason: 'not-stopped' })
  }, 30000)
})

describe('an update through npx respects the choices', () => {
  const autostart = (home: string) => join(home, '.config', 'autostart', 'specialist-agent-agente.desktop')

  it('whoever refused autostart does not get it back; with no stored choice, the default applies', async () => {
    const port = await fakeAgent('3.0.0')
    const refused = fakeHome(port)
    writeFileSync(join(refused.c.agent, 'preferencias.json'), JSON.stringify({ autoStart: false, desktop: false, protocol: false }))
    const r = await openManager({ ...opening(refused.c, pkg('3.0.0')), version: '3.0.0' })
    expect(r.ok).toBe(true)
    expect(existsSync(autostart(refused.home))).toBe(false)
    const defaultValue = fakeHome(port)
    await openManager({ ...opening(defaultValue.c, pkg('3.0.0')), version: '3.0.0' })
    expect(existsSync(autostart(defaultValue.home))).toBe(true)
  }, 30000)
})

describe('remove with a running agent that does not shut down', () => {
  it('with the code and the pid from the state, but the agent does not shut down, it refuses and leaves the folder', async () => {
    const port = await fakeAgent('1.0.0')
    const { home, c } = fakeHome(port)
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await cmdAgent(['uninstall'], {})).toBe(1)
      expect(existsSync(c.agent)).toBe(true)
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
  }, 60000)
})

describe('the secret code only goes to whoever the state names (#130)', () => {
  it('another process on the port (pid different from the state) is not the agent and never gets the code', async () => {
    const porta = await fakeAgent('1.0.0', 0, 7)
    const { home, c } = fakeHome(porta) // the state names this process; the one answering is pid 7
    authorizations.length = 0
    expect(await agentFromState(c.state)).toBeNull()
    expect(await askAgent(c, ['x'])).toBe(false)
    const target = { port: porta, token: TOKEN, pid: PID }
    await expect(callAgent(target, '/api/request', { ids: ['x'] })).rejects.toThrow()
    // Whoever is on the port is not the agent: it gets nothing, and stopping counts only when the state's process ends (R28).
    let rounds = 0
    expect(await shutDown(target, fetch, { alive: () => ++rounds < 3, pause: async () => undefined })).toBe(true)
    expect(rounds).toBe(3)
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await cmdAgent(['stop'], {})).toBe(0)
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
    expect(authorizations).toEqual([])
  })

  it('a state without a pid (or without a code) names no one', async () => {
    const porta = await fakeAgent('1.0.0')
    const { c } = fakeHome(porta, false)
    expect(await agentFromState(c.state)).toBeNull()
    writeFileSync(c.state, JSON.stringify({ token: TOKEN, port: porta }))
    expect(await agentFromState(c.state)).toBeNull()
  })

  it('the port comes from the state and the pid matches: it is the user\'s agent', async () => {
    const porta = await fakeAgent('2.0.0')
    const { c } = fakeHome(porta)
    expect(await agentFromState(c.state)).toMatchObject({ port: porta, token: TOKEN, pid: PID, health: { version: '2.0.0' } })
    authorizations.length = 0
    expect(await askAgent(c, ['x'])).toBe(true)
    expect(authorizations).toEqual([`Bearer ${TOKEN}`])
  })

  it('waitForAgent follows the state: the port the agent wrote later is the one that counts', async () => {
    const porta = await fakeAgent('2.0.0')
    const { c } = fakeHome(porta)
    writeFileSync(c.state, JSON.stringify({ token: TOKEN, port: porta + 1, pid: PID })) // wrong port at first
    setTimeout(() => writeFileSync(c.state, JSON.stringify({ token: TOKEN, port: porta, pid: PID })), 400)
    expect((await waitForAgent(c.state, 5000))?.port).toBe(porta)
  })
})

describe('a terminal newer than the agent (3.2.0, old API paths)', () => {
  it('health falls back to the old path only when the English one is not the agent JSON, and says legacy', async () => {
    const port = await fakeOldAgent(7)
    oldPaths.length = 0
    expect(await health(port)).toEqual({ app: 'specialist-agent', version: '3.2.0', pid: 7, legacy: true })
    expect(oldPaths).toEqual(['GET /health', 'GET /saude'])
    // A new agent answers the English path: the old one is never asked.
    const now = await fakeAgent('3.3.0', 0, 8)
    expect(await health(now)).toEqual({ app: 'specialist-agent', version: '3.3.0', pid: 8 })
  })

  it('a POST that gets 404 goes again to the old path; the reply comes with the English keys and error codes', async () => {
    const port = await fakeOldAgent()
    oldPaths.length = 0
    expect(await postAgent(port, TOKEN, '/api/entry', {})).toEqual({ status: 200, ok: true, json: { code: 'old-code' }, legacy: true })
    expect(oldPaths).toEqual(['POST /api/entry', 'POST /api/entrada'])
    expect(await postAgent(port, TOKEN, '/api/call/x', [])).toMatchObject({ status: 500, json: { ok: false, error: 'internal' }, legacy: true })
    // A path with no old name is not sent twice.
    oldPaths.length = 0
    expect(await postAgent(port, TOKEN, '/api/other', {})).toMatchObject({ status: 404, json: { error: 'not-found' }, legacy: false })
    expect(oldPaths).toEqual(['POST /api/other'])
  })

  it('the request from the terminal reaches the old agent of the state', async () => {
    const port = await fakeOldAgent()
    const { c } = fakeHome(port)
    oldPaths.length = 0
    expect(await askAgent(c, ['x'])).toBe(true)
    expect(oldPaths).toContain('POST /api/pedido')
  })
})

describe('stop and remove when the state does not find the agent (#130)', () => {
  const withHome = async (home: string, fn: () => Promise<void>) => {
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      await fn()
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
  }

  it('unreadable agente.json and an agent answering on the default port: stop and remove refuse and leave the folder', async (t) => {
    let port: number
    try {
      port = await fakeAgent('1.0.0', 47821)
    } catch {
      return t.skip() // the default port is in use on this machine
    }
    const { home, c } = fakeHome(port, false) // without the code, the state does not read
    await withHome(home, async () => {
      expect(await cmdAgent(['stop'], {})).toBe(1)
      expect(await cmdAgent(['uninstall'], {})).toBe(1)
      expect(await cmdAgent(['uninstall'], { allData: true })).toBe(1)
      expect(existsSync(c.agent)).toBe(true)
    })
  }, 60000)

  it('readable state without a pid (agent stopped) with another program on the default port: stop says stopped, without refusing', async (t) => {
    let port: number
    try {
      port = await fakeAgent('1.0.0', 47821, 9)
    } catch {
      return t.skip()
    }
    const { home, c } = fakeHome(port)
    writeFileSync(c.state, JSON.stringify({ token: TOKEN, port: 1 })) // no pid
    await withHome(home, async () => {
      expect(await cmdAgent(['stop'], {})).toBe(0)
    })
  })

  it('the lock names a live agent that the state does not find: stop and remove refuse', async () => {
    const { home, c } = fakeHome(1) // port 1: nobody answers
    writeFileSync(c.state, JSON.stringify({ token: TOKEN, port: 1 }))
    writeFileSync(c.state + '.lock', String(process.pid)) // a live process
    await withHome(home, async () => {
      expect(await cmdAgent(['stop'], {})).toBe(1)
      expect(await cmdAgent(['uninstall'], {})).toBe(1)
      expect(existsSync(c.agent)).toBe(true)
    })
  })
})
