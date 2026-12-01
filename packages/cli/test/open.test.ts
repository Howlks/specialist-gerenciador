// Open, stop and remove with a fake agent up (#124). Only local network, temporary folder and SA_HOME.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openManager, askAgent } from '../src/agent/open.ts'
import { agentPaths } from '../src/agent/paths.ts'
import { agentFromState, callAgent, shutDown, waitForAgent } from '../src/agent/process.ts'
import { cmdAgent } from '../src/commands/agent.ts'

const TOKEN = 'x'.repeat(40)
const servers: Server[] = []
afterEach(() => {
  for (const s of servers.splice(0)) s.close()
})

/** The Authorization headers the fake agents received (who gets the secret code). */
const authorizations: string[] = []

/** Fake agent: answers /saude and ignores /api/desligar (does not stop). */
function fakeAgent(versao: string, port = 0, pid = 1): Promise<number> {
  return new Promise((ok, error) => {
    const s = createServer((req, res) => {
      res.setHeader('content-type', 'application/json')
      if (req.headers.authorization) authorizations.push(String(req.headers.authorization))
      if (req.url === '/saude') res.end(JSON.stringify({ app: 'specialist-agent', versao, pid }))
      else res.end('{}')
    })
    s.once('error', error)
    s.listen(port, '127.0.0.1', () => {
      servers.push(s)
      ok((s.address() as AddressInfo).port)
    })
  })
}

function fakeHome(porta: number, withToken = true) {
  const home = mkdtempSync(join(tmpdir(), 'sa-cli-abrir-'))
  const c = agentPaths('linux', home)
  mkdirSync(c.agente, { recursive: true })
  writeFileSync(c.carregador, '// x')
  writeFileSync(c.atual, '{"versao":"2.0.0"}')
  writeFileSync(c.estado, JSON.stringify(withToken ? { token: TOKEN, porta, pid: 1 } : { porta, pid: 1 }))
  return { home, c }
}

const opening = (c: ReturnType<typeof agentPaths>, dist: string) => ({ os: 'linux' as const, c, dist, versao: '2.0.0', ir: '/', janela: false, semInstalar: false, dizer: () => undefined, run: () => ({ status: 0, stdout: '', stderr: '' }) })

const pkg = (version: string) => {
  const pkg = mkdtempSync(join(tmpdir(), 'sa-pkg-'))
  mkdirSync(join(pkg, 'dist', 'interface'), { recursive: true })
  writeFileSync(join(pkg, 'dist', 'interface', 'index.html'), '')
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ version: version }))
  return join(pkg, 'dist')
}

describe('open with an old agent running', () => {
  it('without the session code, or if the agent does not shut down, it does not count as open', async () => {
    const port = await fakeAgent('1.0.0')
    const dist = pkg('2.0.0')
    expect(await openManager(opening(fakeHome(port).c, dist))).toEqual({ ok: false, motivo: 'nao-desligou' })
  }, 30000)
})

describe('an update through npx respects the choices', () => {
  const autostart = (home: string) => join(home, '.config', 'autostart', 'specialist-agent-agente.desktop')

  it('whoever refused autostart does not get it back; with no stored choice, the default applies', async () => {
    const port = await fakeAgent('3.0.0')
    const refused = fakeHome(port)
    writeFileSync(join(refused.c.agente, 'preferencias.json'), JSON.stringify({ inicioAutomatico: false, areaDeTrabalho: false, protocolo: false }))
    const r = await openManager({ ...opening(refused.c, pkg('3.0.0')), versao: '3.0.0' })
    expect(r.ok).toBe(true)
    expect(existsSync(autostart(refused.home))).toBe(false)
    const defaultValue = fakeHome(port)
    await openManager({ ...opening(defaultValue.c, pkg('3.0.0')), versao: '3.0.0' })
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
      expect(await cmdAgent(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
  }, 60000)
})

describe('the secret code only goes to whoever the state names (#130)', () => {
  it('another process on the port (pid different from the state) is not the agent and never gets the code', async () => {
    const porta = await fakeAgent('1.0.0', 0, 7)
    const { home, c } = fakeHome(porta) // the state says pid 1; the one answering is pid 7
    authorizations.length = 0
    expect(await agentFromState(c.estado)).toBeNull()
    expect(await askAgent(c, ['x'])).toBe(false)
    const target = { porta, token: TOKEN, pid: 1 }
    await expect(callAgent(target, '/api/pedido', { ids: ['x'] })).rejects.toThrow()
    // Whoever is on the port is no longer the agent: nothing to stop.
    expect(await shutDown(target)).toBe(true)
    const before = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await cmdAgent(['parar'], {})).toBe(0)
    } finally {
      if (before === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = before
    }
    expect(authorizations).toEqual([])
  })

  it('a state without a pid (or without a code) names no one', async () => {
    const porta = await fakeAgent('1.0.0')
    const { c } = fakeHome(porta, false)
    expect(await agentFromState(c.estado)).toBeNull()
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta }))
    expect(await agentFromState(c.estado)).toBeNull()
  })

  it('the port comes from the state and the pid matches: it is the user\'s agent', async () => {
    const porta = await fakeAgent('2.0.0')
    const { c } = fakeHome(porta)
    expect(await agentFromState(c.estado)).toMatchObject({ porta, token: TOKEN, pid: 1, saude: { versao: '2.0.0' } })
    authorizations.length = 0
    expect(await askAgent(c, ['x'])).toBe(true)
    expect(authorizations).toEqual([`Bearer ${TOKEN}`])
  })

  it('waitForAgent follows the state: the port the agent wrote later is the one that counts', async () => {
    const porta = await fakeAgent('2.0.0')
    const { c } = fakeHome(porta)
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: porta + 1, pid: 1 })) // wrong port at first
    setTimeout(() => writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta, pid: 1 })), 400)
    expect((await waitForAgent(c.estado, 5000))?.porta).toBe(porta)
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
      expect(await cmdAgent(['parar'], {})).toBe(1)
      expect(await cmdAgent(['remover'], {})).toBe(1)
      expect(await cmdAgent(['remover'], { tudo: true })).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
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
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: 1 })) // no pid
    await withHome(home, async () => {
      expect(await cmdAgent(['parar'], {})).toBe(0)
    })
  })

  it('the lock names a live agent that the state does not find: stop and remove refuse', async () => {
    const { home, c } = fakeHome(1) // port 1: nobody answers
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: 1 }))
    writeFileSync(c.estado + '.lock', String(process.pid)) // a live process
    await withHome(home, async () => {
      expect(await cmdAgent(['parar'], {})).toBe(1)
      expect(await cmdAgent(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    })
  })
})
