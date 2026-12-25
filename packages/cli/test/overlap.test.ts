// `overlap` in the terminal (docs/specs/core/cross-project-overlap.md): the real program over a fake home folder.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createFakeHome, skill, snapshot, write } from './small-home.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(f: ReturnType<typeof createFakeHome>, args: string[], lang = 'en') {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: lang, HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, 'overlap', ...args], { encoding: 'utf8', env, cwd: f.project, timeout: 60000 })
  return { code: p.status, out: p.stdout, all: p.stdout + p.stderr }
}

describe('overlap', { timeout: 120000 }, () => {
  it('shows each group with its places and a suggestion, exits 0 and changes nothing', () => {
    const f = createFakeHome()
    write(join(f.project, '.claude', 'skills', 'sql-helper', 'SKILL.md'), skill('sql-helper', 'Write SQL queries for Postgres databases and data analysis.'))
    write(join(f.project, '.claude', 'skills', 'caveman', 'SKILL.md'), skill('caveman', 'Changed.'))
    const before = snapshot(f.root)
    const r = run(f, [])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/sql-helper\s+Copies · skill\s+left over ~\d+ tokens per conversation/)
    expect(r.out).toMatch(/caveman\s+Different versions/)
    expect(r.out).toContain('differ: SKILL.md')
    expect(r.out).toMatch(/Keep the global one and delete the copy/)
    expect(r.out).toContain('Nothing was changed')
    expect(r.out.indexOf('sql-helper')).toBeLessThan(r.out.indexOf('caveman'))
    expect(run(f, ['--ai', 'codex'], 'pt').out).toContain('Nenhuma sobreposição')
    expect(snapshot(f.root)).toEqual(before)
  })

  it('refuses a missing folder, a positional argument and a flag of another command', () => {
    const f = createFakeHome()
    const missing = run(f, ['--folder', join(f.root, 'nada')])
    expect(missing.code).toBe(1)
    expect(missing.all).toContain('Not a folder')
    expect(run(f, ['x']).code).toBe(1)
    expect(run(f, ['--all']).code).toBe(1)
  })

  it('does not suggest taking out what the policy requires, and says when the policy cannot be read', () => {
    const f = createFakeHome()
    const policy = join(f.project, 'specialist-policy.json')
    write(join(f.project, '.claude', 'skills', 'caveman', 'SKILL.md'), skill('caveman', 'Terse answers that save tokens.'))
    write(policy, JSON.stringify({ version: 1, required: ['caveman'] }))
    const r = run(f, ['--ai', 'claude'])
    expect(r.code, r.all).toBe(0)
    expect(r.out).toContain('The team policy requires caveman')
    expect(r.out).not.toMatch(/delete the copy|library store/)
    write(policy, '{ broken')
    const invalid = run(f, ['--ai', 'claude'])
    expect(invalid.code).toBe(0)
    expect(invalid.out).toContain('The policy has problems')
    expect(invalid.out).toMatch(/caveman\s+Copies/)
  })
})
