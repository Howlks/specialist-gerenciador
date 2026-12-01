// A folder that already exists in place of the clone, in the terminal: it is only reused if it is a clone of the same address.
// Everything in a temporary folder; the "clone" is Node itself, no network.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Plan } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { executePlan } from '../src/install/execute.ts'

const URL = 'https://github.com/dono/projeto'
let pasta: string
let linhas: string[]

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), 'sa-clone-cli-'))
  linhas = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void linhas.push(String(l)))
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(pasta, { recursive: true, force: true })
})

function plano(steps: Step[]): Plan {
  const item = { m: { id: 'a', name: 'A', need: [] }, status: 'install', steps, why: null }
  return { os: 'linux', base: join(pasta, 'base'), home: pasta, torch: 'cpu', items: [item], prereqs: [], prereqSteps: [], notices: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan
}

function passos(dir: string) {
  const marca = join(pasta, 'clonou.txt')
  const clone: Step = { type: 'exec', file: process.execPath, args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marca)}, '1')`], unlessExists: dir, cloneOf: URL }
  return { marca, steps: [clone] }
}

it('pasta que já existe e não é um clone do endereço faz o item falhar, sem mexer nela', () => {
  const dir = join(pasta, 'base', 'projeto')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'meu.txt'), 'da pessoa')
  const { marca, steps } = passos(dir)
  const r = executePlan(plano(steps))
  expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
  expect(existsSync(marca)).toBe(false)
  expect(readFileSync(join(dir, 'meu.txt'), 'utf8')).toBe('da pessoa')
  // The line is wrapped at the terminal width.
  expect(linhas.join(' ').replace(/\s+/g, ' ')).toContain('não é um clone de ' + URL)
})

it('pasta que já é um clone do mesmo endereço é usada como está', () => {
  const dir = join(pasta, 'base', 'projeto')
  mkdirSync(join(dir, '.git'), { recursive: true })
  writeFileSync(join(dir, '.git', 'config'), `[remote "origin"]\n\turl = ${URL}.git\n`)
  const { marca, steps } = passos(dir)
  const r = executePlan(plano(steps))
  expect(r.ok.map((it) => it.m.id)).toEqual(['a'])
  expect(existsSync(marca)).toBe(false)
  expect(linhas.join('\n')).toContain('sem atualizar')
})
