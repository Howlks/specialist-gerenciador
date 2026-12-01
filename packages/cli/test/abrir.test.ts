// Open, stop and remove with a fake agent up (#124). Only local network, temporary folder and SA_HOME.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { abrirGerenciador, pedirAoAgente } from '../src/agente/abrir.ts'
import { caminhos } from '../src/agente/caminhos.ts'
import { agenteDoEstado, chamarAgente, desligar, esperarAgente } from '../src/agente/processo.ts'
import { cmdAgente } from '../src/commands/agente.ts'

const TOKEN = 'x'.repeat(40)
const servidores: Server[] = []
afterEach(() => {
  for (const s of servidores.splice(0)) s.close()
})

/** The Authorization headers the fake agents received (who gets the secret code). */
const autorizacoes: string[] = []

/** Fake agent: answers /saude and ignores /api/desligar (does not stop). */
function agenteFalso(versao: string, porta = 0, pid = 1): Promise<number> {
  return new Promise((ok, erro) => {
    const s = createServer((req, res) => {
      res.setHeader('content-type', 'application/json')
      if (req.headers.authorization) autorizacoes.push(String(req.headers.authorization))
      if (req.url === '/saude') res.end(JSON.stringify({ app: 'specialist-agent', versao, pid }))
      else res.end('{}')
    })
    s.once('error', erro)
    s.listen(porta, '127.0.0.1', () => {
      servidores.push(s)
      ok((s.address() as AddressInfo).port)
    })
  })
}

function casa(porta: number, comToken = true) {
  const home = mkdtempSync(join(tmpdir(), 'sa-cli-abrir-'))
  const c = caminhos('linux', home)
  mkdirSync(c.agente, { recursive: true })
  writeFileSync(c.carregador, '// x')
  writeFileSync(c.atual, '{"versao":"2.0.0"}')
  writeFileSync(c.estado, JSON.stringify(comToken ? { token: TOKEN, porta, pid: 1 } : { porta, pid: 1 }))
  return { home, c }
}

const abertura = (c: ReturnType<typeof caminhos>, dist: string) => ({ os: 'linux' as const, c, dist, versao: '2.0.0', ir: '/', janela: false, semInstalar: false, dizer: () => undefined, run: () => ({ status: 0, stdout: '', stderr: '' }) })

const pacote = (versao: string) => {
  const pkg = mkdtempSync(join(tmpdir(), 'sa-pkg-'))
  mkdirSync(join(pkg, 'dist', 'interface'), { recursive: true })
  writeFileSync(join(pkg, 'dist', 'interface', 'index.html'), '')
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ version: versao }))
  return join(pkg, 'dist')
}

describe('abrir com agente antigo no ar', () => {
  it('sem o código da sessão, ou se o agente não desliga, não conta como aberto', async () => {
    const porta = await agenteFalso('1.0.0')
    const dist = pacote('2.0.0')
    expect(await abrirGerenciador(abertura(casa(porta).c, dist))).toEqual({ ok: false, motivo: 'nao-desligou' })
  }, 30000)
})

describe('atualização pelo npx respeita as escolhas', () => {
  const inicio = (home: string) => join(home, '.config', 'autostart', 'specialist-agent-agente.desktop')

  it('quem recusou o início automático não o ganha de volta; sem escolha guardada, vale o padrão', async () => {
    const porta = await agenteFalso('3.0.0')
    const recusou = casa(porta)
    writeFileSync(join(recusou.c.agente, 'preferencias.json'), JSON.stringify({ inicioAutomatico: false, areaDeTrabalho: false, protocolo: false }))
    const r = await abrirGerenciador({ ...abertura(recusou.c, pacote('3.0.0')), versao: '3.0.0' })
    expect(r.ok).toBe(true)
    expect(existsSync(inicio(recusou.home))).toBe(false)
    const padrao = casa(porta)
    await abrirGerenciador({ ...abertura(padrao.c, pacote('3.0.0')), versao: '3.0.0' })
    expect(existsSync(inicio(padrao.home))).toBe(true)
  }, 30000)
})

describe('remover com o agente no ar que não desliga', () => {
  it('com o código e o pid do estado, mas o agente não desliga, recusa e deixa a pasta', async () => {
    const porta = await agenteFalso('1.0.0')
    const { home, c } = casa(porta)
    const antes = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await cmdAgente(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
  }, 60000)
})

describe('o código secreto só vai a quem o estado nomeia (#130)', () => {
  it('outro processo na porta (pid diferente do estado) não é o agente e nunca recebe o código', async () => {
    const porta = await agenteFalso('1.0.0', 0, 7)
    const { home, c } = casa(porta) // the state says pid 1; the one answering is pid 7
    autorizacoes.length = 0
    expect(await agenteDoEstado(c.estado)).toBeNull()
    expect(await pedirAoAgente(c, ['x'])).toBe(false)
    const alvo = { porta, token: TOKEN, pid: 1 }
    await expect(chamarAgente(alvo, '/api/pedido', { ids: ['x'] })).rejects.toThrow()
    // Whoever is on the port is no longer the agent: nothing to stop.
    expect(await desligar(alvo)).toBe(true)
    const antes = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await cmdAgente(['parar'], {})).toBe(0)
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
    expect(autorizacoes).toEqual([])
  })

  it('o estado sem pid (ou sem código) não nomeia ninguém', async () => {
    const porta = await agenteFalso('1.0.0')
    const { c } = casa(porta, false)
    expect(await agenteDoEstado(c.estado)).toBeNull()
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta }))
    expect(await agenteDoEstado(c.estado)).toBeNull()
  })

  it('a porta vem do estado e o pid confere: é o agente do usuário', async () => {
    const porta = await agenteFalso('2.0.0')
    const { c } = casa(porta)
    expect(await agenteDoEstado(c.estado)).toMatchObject({ porta, token: TOKEN, pid: 1, saude: { versao: '2.0.0' } })
    autorizacoes.length = 0
    expect(await pedirAoAgente(c, ['x'])).toBe(true)
    expect(autorizacoes).toEqual([`Bearer ${TOKEN}`])
  })

  it('esperarAgente acompanha o estado: a porta que o agente gravou depois é a que vale', async () => {
    const porta = await agenteFalso('2.0.0')
    const { c } = casa(porta)
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: porta + 1, pid: 1 })) // wrong port at first
    setTimeout(() => writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta, pid: 1 })), 400)
    expect((await esperarAgente(c.estado, 5000))?.porta).toBe(porta)
  })
})

describe('parar e remover sem o estado achar o agente (#130)', () => {
  const comHome = async (home: string, fn: () => Promise<void>) => {
    const antes = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      await fn()
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
  }

  it('agente.json ilegível e um agente respondendo na porta padrão: parar e remover recusam e deixam a pasta', async (t) => {
    let porta: number
    try {
      porta = await agenteFalso('1.0.0', 47821)
    } catch {
      return t.skip() // the default port is in use on this machine
    }
    const { home, c } = casa(porta, false) // without the code, the state does not read
    await comHome(home, async () => {
      expect(await cmdAgente(['parar'], {})).toBe(1)
      expect(await cmdAgente(['remover'], {})).toBe(1)
      expect(await cmdAgente(['remover'], { tudo: true })).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    })
  }, 60000)

  it('estado legível e sem pid (agente desligado) com outro programa na porta padrão: parar diz desligado, sem recusar', async (t) => {
    let porta: number
    try {
      porta = await agenteFalso('1.0.0', 47821, 9)
    } catch {
      return t.skip()
    }
    const { home, c } = casa(porta)
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: 1 })) // no pid
    await comHome(home, async () => {
      expect(await cmdAgente(['parar'], {})).toBe(0)
    })
  })

  it('a trava nomeia um agente vivo que o estado não acha: parar e remover recusam', async () => {
    const { home, c } = casa(1) // port 1: nobody answers
    writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta: 1 }))
    writeFileSync(c.estado + '.lock', String(process.pid)) // a live process
    await comHome(home, async () => {
      expect(await cmdAgente(['parar'], {})).toBe(1)
      expect(await cmdAgente(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    })
  })
})
