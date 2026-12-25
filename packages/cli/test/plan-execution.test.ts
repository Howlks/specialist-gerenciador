// Plan execution in the terminal: a folder that cannot be created and an item that fails midway.
// Everything in a temporary folder; the commands are Node itself, no network.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Plan } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { standIns } from '@specialist-agent/core/test/ai-stand-ins'
import { executePlan } from '../src/install/execute.ts'
import { tempFolder } from './temp-folder.ts'

let folder: string
let lines: string[]

beforeEach(() => {
  folder = tempFolder('sa-execucao-')
  lines = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void lines.push(String(l)))
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

const item = (id: string, steps: Step[]) => ({ m: { id, name: id.toUpperCase(), need: [] }, status: 'ok', steps, why: null })

function plan(base: string, items: ReturnType<typeof item>[]): Plan {
  return { os: 'linux', base, home: folder, torch: 'cpu', items, prereqs: [], prereqSteps: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan
}

/** A path that cannot be created: it has a file in the middle. */
function impossiblePath(): string {
  const file = join(folder, 'arquivo')
  writeFileSync(file, 'x')
  return join(file, 'dentro')
}

const node = (code: string): Step => ({ type: 'exec', file: process.execPath, args: ['-e', code] })

describe('executePlan', () => {
  it('a connector that is already in Claude Code stays as it is: no command runs and the item is done', () => {
    for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, folder)
    vi.stubEnv('CLAUDE_CONFIG_DIR', '')
    // Only the stand-in of `claude` here: a step that ran would fail.
    vi.stubEnv('PATH', standIns())
    writeFileSync(join(folder, '.claude.json'), JSON.stringify({ mcpServers: { playwright: { command: 'npx', args: ['mine'] } } }))
    mkdirSync(join(folder, '.claude'))
    const add = (name: string): Step => ({ type: 'shell', cmd: `claude mcp add --scope user ${name} -- npx some-package@1.0.0` })
    const r = executePlan(plan(join(folder, 'base'), [item('a', [add('playwright')]), item('b', [add('other')])]))
    vi.unstubAllEnvs()
    expect([r.ok.map((x) => x.m.id), r.failed.map((x) => x.m.id)]).toEqual([['a'], ['b']])
    expect(lines.join('\n')).toContain('playwright já está no Claude Code: não mexi.')
  })

  it('a failing mkdir step stops only that item: the next ones run and the summary is printed', () => {
    const r = executePlan(plan(join(folder, 'base'), [item('a', [{ type: 'mkdir', path: impossiblePath() }]), item('b', [{ type: 'mkdir', path: join(folder, 'base', 'b') }])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(r.ok.map((it) => it.m.id)).toEqual(['b'])
    const text = lines.join('\n')
    expect(text).toContain('Não consegui criar a pasta')
    expect(text).toContain('Resumo')
  })

  it('a base folder that cannot be created: nothing runs, every item has a problem and the summary is printed', () => {
    const mark = join(folder, 'rodou.txt')
    const r = executePlan(plan(impossiblePath(), [item('a', [node(`require('fs').writeFileSync(${JSON.stringify(mark)}, '1')`)])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(r.ok).toEqual([])
    expect(existsSync(mark)).toBe(false)
    const text = lines.join('\n')
    expect(text).toContain('Não consegui criar a pasta')
    expect(text).toContain('Com problema: A')
    expect(text).not.toContain('Tudo ficou na pasta')
  })

  it('an item that fails midway is not undone, and the terminal lists what was left in place', () => {
    const done = join(folder, 'base', 'feita')
    const r = executePlan(plan(join(folder, 'base'), [item('a', [{ type: 'msg', text: 'só um aviso' }, { type: 'mkdir', path: done }, node('process.exit(3)')])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(existsSync(done)).toBe(true)
    const text = lines.join('\n')
    expect(text).toContain('Não desfiz o que já tinha rodado antes do erro')
    expect(text).toContain('cria a pasta')
    expect(text).not.toMatch(/Ficou no lugar:[\s\S]*só um aviso/)
    expect(text).toContain('e o que ficou no lugar.')
  })

  it('a folder that already existed does not show up as an error leftover, and what was in it stays', () => {
    const old = join(folder, 'base', 'voz ção')
    mkdirSync(old, { recursive: true })
    writeFileSync(join(old, 'modelo-antigo.bin'), 'x')
    const r = executePlan(plan(join(folder, 'base'), [item('a', [{ type: 'mkdir', path: old }, node('process.exit(3)')])]))
    expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
    expect(existsSync(join(old, 'modelo-antigo.bin'))).toBe(true)
    const text = lines.join('\n')
    expect(text).toContain('Algo deu errado em A')
    expect(text).not.toContain('Não desfiz')
    expect(text).not.toContain('e o que ficou no lugar')
  })

  it('an exec skipped by unlessExists (a folder that already existed) does not show up as an error leftover', () => {
    const mark = join(folder, 'clonou.txt')
    const existing = join(folder, 'base', 'repo')
    mkdirSync(existing, { recursive: true })
    const clone: Step = { ...node(`require('fs').writeFileSync(${JSON.stringify(mark)}, '1')`), unlessExists: existing } as Step
    executePlan(plan(join(folder, 'base'), [item('a', [clone, node('process.exit(3)')])]))
    expect(existsSync(mark)).toBe(false)
    const text = lines.join('\n')
    expect(text).toContain('já existe. Vou usar ela')
    expect(text).toContain('Algo deu errado em A')
    expect(text).not.toContain('Não desfiz')
  })

  it('a lenient shell that ended with an error (marketplace already added) does not show up as an error leftover', () => {
    executePlan(plan(join(folder, 'base'), [item('a', [{ type: 'shell', cmd: 'exit 1', lenient: true }, node('process.exit(3)')])]))
    const text = lines.join('\n')
    expect(text).toContain('Seguindo: esse marketplace provavelmente já estava adicionado.')
    expect(text).toContain('Algo deu errado em A')
    expect(text).not.toContain('Não desfiz')
  })

  it('an item that fails on the first step does not mention leftovers', () => {
    executePlan(plan(join(folder, 'base'), [item('a', [node('process.exit(3)')])]))
    const text = lines.join('\n')
    expect(text).toContain('Algo deu errado em A')
    expect(text).not.toContain('Não desfiz')
    expect(text).not.toContain('e o que ficou no lugar')
  })
})
