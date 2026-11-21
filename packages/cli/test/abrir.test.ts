// Abrir, parar e remover com um agente falso no ar (#124). Só rede local, pasta temporária e SA_HOME.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { abrirGerenciador } from '../src/agente/abrir.ts'
import { caminhos } from '../src/agente/caminhos.ts'
import { cmdAgente } from '../src/commands/agente.ts'

const TOKEN = 'x'.repeat(40)
const servidores: Server[] = []
afterEach(() => {
  for (const s of servidores.splice(0)) s.close()
})

/** Agente falso: responde /saude e ignora /api/desligar (não desliga). */
function agenteFalso(versao: string, porta = 0): Promise<number> {
  return new Promise((ok, erro) => {
    const s = createServer((req, res) => {
      res.setHeader('content-type', 'application/json')
      if (req.url === '/saude') res.end(JSON.stringify({ app: 'specialist-agent', versao, pid: 1 }))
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
  writeFileSync(c.estado, JSON.stringify(comToken ? { token: TOKEN, porta } : { porta }))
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

describe('parar e remover com o agente no ar e sem o código', () => {
  it('parar não diz já desligado; remover recusa e deixa a pasta', async () => {
    let porta: number
    try {
      porta = await agenteFalso('1.0.0', 47821)
    } catch {
      return // a porta padrão está em uso nesta máquina
    }
    const { home, c } = casa(porta, false)
    // Sem o código, lerEstado devolve null e a porta volta ao padrão: é onde o agente falso está.
    const antes = process.env.SA_HOME
    process.env.SA_HOME = home
    try {
      expect(await abrirGerenciador(abertura(c, pacote('2.0.0')))).toEqual({ ok: false, motivo: 'nao-desligou' })
      expect(await cmdAgente(['parar'], {})).toBe(1)
      expect(await cmdAgente(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
      // Com o código mas sem o agente desligar, também recusa.
      writeFileSync(c.estado, JSON.stringify({ token: TOKEN, porta }))
      expect(await cmdAgente(['remover'], {})).toBe(1)
      expect(existsSync(c.agente)).toBe(true)
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
  }, 60000)
})
