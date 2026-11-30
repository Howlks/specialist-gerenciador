// O atual.json e o carregador (iniciar.mjs): gravados por temporário e troca de nome, e o carregador conserta um
// atual.json que não dá para ler. Tudo em pasta temporária, com versões falsas.
import { spawnSync } from 'node:child_process'
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CARREGADOR, caminhos } from '../src/agente/caminhos.ts'
import { marcarVersao } from '../src/agente/instalacao.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
/** Um link para o arquivo de agora: gravação por cima muda o link; troca de nome deixa o link com o conteúdo de antes. */
const fotoPorLink = (arquivo: string) => {
  const link = arquivo + '.link'
  linkSync(arquivo, link)
  return () => readFileSync(link, 'utf8')
}

/** Uma pasta de agente com versões falsas e o carregador de verdade. `estado` é o texto do agente.json, ao lado dela. */
function montar(versoes: Record<string, string>, atual: string | null, estado: string | null = null) {
  const raiz = tmp()
  const dir = join(raiz, 'agente')
  mkdirSync(join(dir, 'versoes'), { recursive: true })
  if (estado !== null) writeFileSync(join(raiz, 'agente.json'), estado)
  for (const [v, corpo] of Object.entries(versoes)) {
    mkdirSync(join(dir, 'versoes', v, 'dist'), { recursive: true })
    writeFileSync(join(dir, 'versoes', v, 'dist', 'specialist-agent.mjs'), corpo)
  }
  writeFileSync(join(dir, 'iniciar.mjs'), CARREGADOR)
  if (atual !== null) writeFileSync(join(dir, 'atual.json'), atual)
  const rodar = ({ antes = [], prova = '' }: { antes?: string[]; prova?: string } = {}) => spawnSync(process.execPath, [...antes, join(dir, 'iniciar.mjs')], { encoding: 'utf8', env: { ...process.env, SA_PROVA: prova } })
  return { dir, raiz, rodar, atual: () => JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8')) }
}

/** Um módulo carregado antes do carregador (`--require`) que anota na saída de erro cada fsync e cada troca de nome. */
function espiaoDeDisco(pasta: string): string[] {
  const arquivo = join(pasta, 'espiao.cjs')
  writeFileSync(
    arquivo,
    [
      "const fs = require('node:fs')",
      "const { basename } = require('node:path')",
      'const { fsyncSync, renameSync } = fs',
      "fs.fsyncSync = (fd) => (process.stderr.write('[fsync]\\n'), fsyncSync(fd))",
      "fs.renameSync = (de, para) => (process.stderr.write('[troca ' + basename(String(para)) + ']\\n'), renameSync(de, para))",
      "require('node:module').syncBuiltinESMExports()",
    ].join('\n'),
  )
  return ['--require', arquivo]
}

describe('marcarVersao grava por temporário e troca de nome', () => {
  it('o atual.json e o carregador trocam inteiros e não sobra temporário', () => {
    const c = caminhos('linux', tmp())
    marcarVersao(c, '3.1.0')
    writeFileSync(c.carregador, '// carregador antigo')
    const atualAntes = fotoPorLink(c.atual)
    const carregadorAntes = fotoPorLink(c.carregador)
    marcarVersao(c, '3.2.0')
    expect(JSON.parse(atualAntes())).toEqual({ versao: '3.1.0' })
    expect(carregadorAntes()).toBe('// carregador antigo')
    expect(JSON.parse(readFileSync(c.atual, 'utf8'))).toEqual({ versao: '3.2.0', anterior: '3.1.0' })
    expect(readFileSync(c.carregador, 'utf8')).toBe(CARREGADOR)
    expect(readdirSync(c.agente).sort()).toEqual(['atual.json', 'atual.json.link', 'iniciar.mjs', 'iniciar.mjs.link'])
  })
})

describe('carregador: atual.json que não dá para ler', { timeout: 30000 }, () => {
  const VERSOES = { '3.2.0': "console.log('SUBIU 3.2.0')", '3.10.0': "console.log('SUBIU 3.10.0')", '3.9.0.baixando': "console.log('SUBIU baixando')" }

  it('cortado no meio: abre a versão instalada mais nova e regrava o atual.json', () => {
    const m = montar(VERSOES, '{"versao":"3.10')
    const r = m.rodar()
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.stderr).toContain('atual.json')
    expect(m.atual()).toEqual({ versao: '3.10.0', anterior: '3.2.0' })
    // Consertado: a partida seguinte abre sem aviso.
    const de_novo = m.rodar()
    expect(de_novo.stdout).toContain('SUBIU 3.10.0')
    expect(de_novo.stderr).toBe('')
  })

  it('vazio, sem a versão ou ausente: também conserta', () => {
    for (const atual of ['', '{"anterior":"3.2.0"}', '[]', null]) {
      const m = montar(VERSOES, atual)
      expect(m.rodar().stdout).toContain('SUBIU 3.10.0')
      expect(m.atual().versao).toBe('3.10.0')
    }
  })

  it('a versão consertada que nem carrega volta para a outra instalada', () => {
    const m = montar({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "throw new Error('quebrou')" }, '{"ver')
    expect(m.rodar().stdout).toContain('SUBIU 3.2.0')
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
  })

  describe('com uma versão baixada que ainda espera instalar', () => {
    const COM_BAIXADA = { '3.1.0': "console.log('SUBIU 3.1.0')", '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "console.log('SUBIU 3.3.0')" }
    const estado = (versao: unknown) => JSON.stringify({ token: 'x'.repeat(43), geracao: 2, versao })

    it('abre a última versão que subiu (a do agente.json), não a baixada, e a anterior é a instalada abaixo dela', () => {
      const m = montar(COM_BAIXADA, '{"versao":"3.2', estado('3.2.0'))
      const r = m.rodar()
      expect(r.stdout).toContain('SUBIU 3.2.0')
      expect(r.stderr).toContain('a última versão que subiu, a 3.2.0')
      expect(m.atual()).toEqual({ versao: '3.2.0', anterior: '3.1.0' })
    })

    it('a mais velha instalada que subiu fica sem anterior', () => {
      const m = montar(COM_BAIXADA, '', estado('3.1.0'))
      expect(m.rodar().stdout).toContain('SUBIU 3.1.0')
      expect(m.atual()).toEqual({ versao: '3.1.0' })
    })

    it('agente.json sem versão, com versão que não está instalada ou ilegível: vale a instalada mais nova', () => {
      for (const e of [estado(undefined), estado('9.9.9'), estado(3), '{"versao":"3.1', 'null']) {
        const m = montar(COM_BAIXADA, '{"versao":"3.2', e)
        const r = m.rodar()
        expect(r.stdout, e).toContain('SUBIU 3.3.0')
        expect(r.stderr, e).toContain('a versão instalada mais nova, a 3.3.0')
        expect(m.atual(), e).toEqual({ versao: '3.3.0', anterior: '3.2.0' })
      }
    })
  })

  it('se nem regravar dá, abre a versão escolhida assim mesmo e avisa com o código do erro', () => {
    const m = montar(VERSOES, null)
    // O atual.json é uma pasta com conteúdo: não dá para ler e a troca de nome falha em qualquer sistema.
    mkdirSync(join(m.dir, 'atual.json'))
    writeFileSync(join(m.dir, 'atual.json', 'dentro.txt'), 'x')
    const r = m.rodar()
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.status).toBe(0)
    expect(r.stderr).toMatch(/atual\.json nem regravar \(E[A-Z]+\)/)
    expect(readdirSync(m.dir).sort()).toEqual(['atual.json', 'iniciar.mjs', 'versoes'])
    expect(readFileSync(join(m.dir, 'atual.json', 'dentro.txt'), 'utf8')).toBe('x')
  })

  it('sem nenhuma versão instalada: sai com erro que diz o que fazer, sem criar o atual.json', () => {
    const m = montar({}, '{"ver')
    const r = m.rodar()
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain('npx specialist-agent abrir')
    expect(readFileSync(join(m.dir, 'atual.json'), 'utf8')).toBe('{"ver')
  })

  it('o conserto manda o atual.json para o disco (fsync) antes da troca de nome', () => {
    const m = montar(VERSOES, '{"versao":"3.10')
    const r = m.rodar({ antes: espiaoDeDisco(m.raiz) })
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.stderr.split(/\r?\n/).filter((l) => l.startsWith('['))).toEqual(['[fsync]', '[troca atual.json]'])
  })

  it('a prova gasta no reinício da atualização troca o atual.json inteiro, com fsync, e não deixa temporário', () => {
    const antes = '{"versao":"3.3.0","anterior":"3.2.0","prova":0}'
    const m = montar({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "console.log('SUBIU 3.3.0')" }, antes)
    const foto = fotoPorLink(join(m.dir, 'atual.json'))
    const r = m.rodar({ antes: espiaoDeDisco(m.raiz), prova: '1' })
    expect(r.stdout).toContain('SUBIU 3.3.0')
    expect(r.stderr.split(/\r?\n/).filter((l) => l.startsWith('['))).toEqual(['[fsync]', '[troca atual.json]'])
    expect(foto()).toBe(antes)
    expect(m.atual()).toEqual({ versao: '3.3.0', anterior: '3.2.0', prova: 1, provaEm: expect.any(Number) })
    expect(readdirSync(m.dir).sort()).toEqual(['atual.json', 'atual.json.link', 'iniciar.mjs', 'versoes'])
    // Outra partida (comando, MCP, link) não gasta a prova: nada é gravado.
    expect(m.rodar({ antes: espiaoDeDisco(m.raiz) }).stderr).toBe('')
  })

  it('a volta para a anterior troca o atual.json inteiro e não deixa temporário', () => {
    const antes = '{"versao":"3.3.0","anterior":"3.2.0","prova":0}'
    const m = montar({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "throw new Error('quebrou')" }, antes)
    const foto = fotoPorLink(join(m.dir, 'atual.json'))
    expect(m.rodar().stdout).toContain('SUBIU 3.2.0')
    expect(foto()).toBe(antes)
    expect(m.atual()).toEqual({ versao: '3.2.0', ruins: ['3.3.0'] })
    expect(readdirSync(m.dir).sort()).toEqual(['atual.json', 'atual.json.link', 'iniciar.mjs', 'versoes'])
  })
})
