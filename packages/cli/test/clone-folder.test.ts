// A folder that already exists in place of the clone, in the terminal: it is only reused if it is a clone of the same address.
// Everything in a temporary folder; the "clone" is Node itself, no network.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Plan } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { executePlan } from '../src/install/execute.ts'
import { tempFolder } from './temp-folder.ts'

const URL = 'https://github.com/dono/projeto'
let folder: string
let lines: string[]

beforeEach(() => {
  folder = tempFolder('sa-clone-cli-')
  lines = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void lines.push(String(l)))
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

function plan(steps: Step[]): Plan {
  const item = { m: { id: 'a', name: 'A', need: [] }, status: 'install', steps, why: null }
  return { os: 'linux', base: join(folder, 'base'), home: folder, torch: 'cpu', items: [item], prereqs: [], prereqSteps: [], notices: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan
}

function cloneSteps(dir: string) {
  const marker = join(folder, 'clonou.txt')
  const clone: Step = { type: 'exec', file: process.execPath, args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, '1')`], unlessExists: dir, cloneOf: URL }
  return { marker, steps: [clone] }
}

it('a folder that already exists and is not a clone of the address makes the item fail, without touching it', () => {
  const dir = join(folder, 'base', 'projeto')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'meu.txt'), 'da pessoa')
  const { marker, steps } = cloneSteps(dir)
  const r = executePlan(plan(steps))
  expect(r.failed.map((it) => it.m.id)).toEqual(['a'])
  expect(existsSync(marker)).toBe(false)
  expect(readFileSync(join(dir, 'meu.txt'), 'utf8')).toBe('da pessoa')
  // The line is wrapped at the terminal width.
  expect(lines.join(' ').replace(/\s+/g, ' ')).toContain('não é um clone de ' + URL)
})

it('a folder that is already a clone of the same address is used as it is', () => {
  const dir = join(folder, 'base', 'projeto')
  mkdirSync(join(dir, '.git'), { recursive: true })
  writeFileSync(join(dir, '.git', 'config'), `[remote "origin"]\n\turl = ${URL}.git\n`)
  const { marker, steps } = cloneSteps(dir)
  const r = executePlan(plan(steps))
  expect(r.ok.map((it) => it.m.id)).toEqual(['a'])
  expect(existsSync(marker)).toBe(false)
  expect(lines.join('\n')).toContain('sem atualizar')
})
