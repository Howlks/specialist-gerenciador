// `library router --dry-run` and `profile pin` in the terminal (core/controller-library.md, core/controller-profiles.md),
// over a fake home folder.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { createFakeHome, snapshot } from './small-home.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(f: ReturnType<typeof createFakeHome>, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: 'en', HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: f.project, timeout: 60000 })
  return { code: p.status, out: p.stdout }
}

it('library router --dry-run shows what it would create and creates nothing', { timeout: 60000 }, () => {
  const f = createFakeHome()
  const before = snapshot(f.root)
  const r = run(f, 'library', 'router', '--dry-run')
  expect(r.code).toBe(0)
  expect(r.out).toContain('specialist-router')
  expect(r.out).toContain('dry run: nothing changed')
  expect(snapshot(f.root)).toEqual(before)
})

it('profile pin warns about a name that matches nothing, and still pins it', { timeout: 60000 }, () => {
  const f = createFakeHome()
  const r = run(f, 'profile', 'pin', 'sql-helper', 'nao-existe')
  expect(r.code).toBe(0)
  expect(r.out).toContain('"nao-existe" matches no installed item')
  expect(r.out).not.toContain('"sql-helper" matches')
  expect(readFileSync(join(f.home, '.specialist-agent', 'profiles.json'), 'utf8')).toContain('nao-existe')
})
