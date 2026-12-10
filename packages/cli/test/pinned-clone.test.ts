// The analyzed commit with real git (security-phase-2 R2, core/install-plan.md R25 and R26, cli-install R31): a local test
// repository (file://) with two commits; the fresh clone ends at the first one, detached, and a folder that already existed
// does not change; a commit the server does not have removes the fresh clone. Everything in a temporary folder, without network.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkoutSteps } from '@specialist-agent/core/pinning'
import type { Plan } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { executePlan } from '../src/install/execute.ts'
import { tempFolder } from './temp-folder.ts'

const ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'Teste', GIT_AUTHOR_EMAIL: 'teste@example.com', GIT_COMMITTER_NAME: 'Teste', GIT_COMMITTER_EMAIL: 'teste@example.com' }
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

let folder: string
let lines: string[]

beforeEach(() => {
  folder = tempFolder('sa-commit-')
  lines = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void lines.push(String(l)))
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** The source repository, with two commits; it serves a commit that is not a branch tip, like GitHub does. */
function source(): { url: string; first: string; second: string } {
  const dir = join(folder, 'origem')
  mkdirSync(dir)
  git(dir, 'init', '-q')
  git(dir, 'config', 'uploadpack.allowReachableSHA1InWant', 'true')
  writeFileSync(join(dir, 'a.txt'), 'primeiro')
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'primeiro')
  const first = git(dir, 'rev-parse', 'HEAD')
  writeFileSync(join(dir, 'a.txt'), 'segundo')
  git(dir, 'commit', '-q', '-am', 'segundo')
  return { url: pathToFileURL(dir).href, first, second: git(dir, 'rev-parse', 'HEAD') }
}

/** The steps of the plan for a `repo` item with the released commit: the core's clone and checkout. */
function steps(url: string, dir: string, commit: string): Step[] {
  return [{ type: 'exec', file: 'git', args: ['clone', '--depth', '1', url, 'projeto'], cwd: join(folder, 'base'), unlessExists: dir, cloneOf: url }, ...checkoutSteps(dir, commit, { afterClone: true })]
}

function run(url: string, dir: string, commit: string) {
  const it = { m: { id: 'projeto', name: 'Projeto', need: [] }, status: 'install', steps: steps(url, dir, commit), why: null }
  return executePlan({ os: 'linux', base: join(folder, 'base'), home: folder, torch: 'cpu', items: [it], prereqs: [], prereqSteps: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan)
}

// Each case starts a real git about ten times; on Windows that alone can pass the default 5 seconds.
describe('install at the analyzed commit, with real git', { timeout: 120000 }, () => {
  it('a fresh clone ends detached at the released commit, not at HEAD', () => {
    const { url, first, second } = source()
    const dir = join(folder, 'base', 'projeto')
    const r = run(url, dir, first)
    expect(r.failed).toEqual([])
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(first)
    expect(git(dir, 'rev-parse', 'HEAD')).not.toBe(second)
    expect(spawnSync('git', ['symbolic-ref', '-q', 'HEAD'], { cwd: dir, env: ENV }).status).not.toBe(0)
  })

  it('a commit the server does not have: the item fails, the fresh clone is removed and a retry clones again', () => {
    const { url, first } = source()
    const dir = join(folder, 'base', 'projeto')
    const failed = run(url, dir, 'b5b01ac4f889a1d2c3e4f5a6b7c8d9e0f1a2b3c4')
    expect(failed.failed.map((x) => x.m.id)).toEqual(['projeto'])
    expect(existsSync(dir)).toBe(false)
    const text = lines.join('\n')
    expect(text.replace(/\s+/g, ' ')).toContain('que acabei de clonar: ela não chegou ao commit analisado')
    expect(text).not.toContain('Ficou no lugar')
    lines.length = 0
    const retry = run(url, dir, first)
    expect(retry.failed).toEqual([])
    expect(lines.join('\n')).not.toContain('já existe')
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(first)
  })

  it('a folder that already has the clone stays where it was: neither fetch nor checkout run', () => {
    const { url, first, second } = source()
    const dir = join(folder, 'base', 'projeto')
    mkdirSync(join(folder, 'base'))
    git(join(folder, 'base'), 'clone', '-q', url, 'projeto')
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(second)
    const r = run(url, dir, first)
    expect(r.failed).toEqual([])
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(second)
    const text = lines.join('\n')
    expect(text).toContain('já existe. Vou usar ela como está, sem atualizar')
    expect(text).not.toContain('checkout --detach')
  })
})
