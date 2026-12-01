// Plan execution in the terminal: a folder that cannot be created and an item that fails midway.
// Everything in a temporary folder; the commands are Node itself, no network.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Plan } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { executePlan } from '../src/install/execute.ts'

let pasta: string
let linhas: string[]

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'sa-execucao-'))
  linhas = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void linhas.push(String(l)))
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(pasta, { recursive: true, force: true })
})

const item = (id: string, steps: Step[]) => ({ m: { id, name: id.toUpperCase(), need: [] }, status: 'ok', steps, why: null })

function plano(base: string, items: ReturnType<typeof item>[]): Plan {
  return { os: 'linux', base, home: pasta, torch: 'cpu', items, prereqs: [], prereqSteps: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan
}

/** A path that cannot be created: it has a file in the middle. */
function caminhoImpossivel(): string {
  const arquivo = join(pasta, 'arquivo')
  writeFileSync(arquivo, 'x')
  return join(arquivo, 'dentro')
}

const node = (codigo: string): Step => ({ type: 'exec', file: process.execPath, args: ['-e', codigo] })

describe('executePlan', () => {
  it('passo mkdir que falha para só aquele item: os próximos rodam e o resumo sai', () => {
    const r = executePlan(plano(join(pasta, 'base'), [item('a', [{ type: 'mkdir', path: caminhoImpossivel() }]), item('b', [{ type: 'mkdir', path: join(pasta, 'base', 'b') }])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(r.ok.map((it) => it.m.id)).toEqual(['b'])
    const texto = linhas.join('\n')
    expect(texto).toContain('Não consegui criar a pasta')
    expect(texto).toContain('Resumo')
  })

  it('pasta base que não dá para criar: nada roda, todo item fica com problema e o resumo sai', () => {
    const marca = join(pasta, 'rodou.txt')
    const r = executePlan(plano(caminhoImpossivel(), [item('a', [node(`require('fs').writeFileSync(${JSON.stringify(marca)}, '1')`)])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(r.ok).toEqual([])
    expect(existsSync(marca)).toBe(false)
    const texto = linhas.join('\n')
    expect(texto).toContain('Não consegui criar a pasta')
    expect(texto).toContain('Com problema: A')
    expect(texto).not.toContain('Tudo ficou na pasta')
  })

  it('item que falha no meio não é desfeito, e o terminal lista o que ficou no lugar', () => {
    const feita = join(pasta, 'base', 'feita')
    const r = executePlan(plano(join(pasta, 'base'), [item('a', [{ type: 'msg', text: 'só um aviso' }, { type: 'mkdir', path: feita }, node('process.exit(3)')])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(existsSync(feita)).toBe(true)
    const texto = linhas.join('\n')
    expect(texto).toContain('Não desfiz o que já tinha rodado antes do erro')
    expect(texto).toContain('cria a pasta')
    expect(texto).not.toMatch(/Ficou no lugar:[\s\S]*só um aviso/)
    expect(texto).toContain('e o que ficou no lugar.')
  })

  it('pasta que já existia antes não aparece como sobra do erro, e o que estava nela fica', () => {
    const antiga = join(pasta, 'base', 'voz ção')
    mkdirSync(antiga, { recursive: true })
    writeFileSync(join(antiga, 'modelo-antigo.bin'), 'x')
    const r = executePlan(plano(join(pasta, 'base'), [item('a', [{ type: 'mkdir', path: antiga }, node('process.exit(3)')])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(existsSync(join(antiga, 'modelo-antigo.bin'))).toBe(true)
    const texto = linhas.join('\n')
    expect(texto).toContain('Algo deu errado em A')
    expect(texto).not.toContain('Não desfiz')
    expect(texto).not.toContain('e o que ficou no lugar')
  })

  it('exec pulado por unlessExists (pasta que já existia) não aparece como sobra do erro', () => {
    const marca = join(pasta, 'clonou.txt')
    const existente = join(pasta, 'base', 'repo')
    mkdirSync(existente, { recursive: true })
    const clone: Step = { ...node(`require('fs').writeFileSync(${JSON.stringify(marca)}, '1')`), unlessExists: existente } as Step
    executePlan(plano(join(pasta, 'base'), [item('a', [clone, node('process.exit(3)')])]))
    expect(existsSync(marca)).toBe(false)
    const texto = linhas.join('\n')
    expect(texto).toContain('já existe. Vou usar ela')
    expect(texto).toContain('Algo deu errado em A')
    expect(texto).not.toContain('Não desfiz')
  })

  it('shell lenient que terminou com erro (marketplace já adicionado) não aparece como sobra do erro', () => {
    executePlan(plano(join(pasta, 'base'), [item('a', [{ type: 'shell', cmd: 'exit 1', lenient: true }, node('process.exit(3)')])]))
    const texto = linhas.join('\n')
    expect(texto).toContain('Seguindo: esse marketplace provavelmente já estava adicionado.')
    expect(texto).toContain('Algo deu errado em A')
    expect(texto).not.toContain('Não desfiz')
  })

  it('item que falha no primeiro passo não fala em sobras', () => {
    executePlan(plano(join(pasta, 'base'), [item('a', [node('process.exit(3)')])]))
    const texto = linhas.join('\n')
    expect(texto).toContain('Algo deu errado em A')
    expect(texto).not.toContain('Não desfiz')
    expect(texto).not.toContain('e o que ficou no lugar')
  })
})
