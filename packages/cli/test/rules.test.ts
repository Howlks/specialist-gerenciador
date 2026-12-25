// `rules` in the terminal (docs/specs/core/rules-and-instructions.md): the real program over a fake home folder.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createFakeHome, snapshot, write } from './small-home.ts'
import { unify } from '../src/commands/rules.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(f: ReturnType<typeof createFakeHome>, args: string[], lang = 'en') {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: lang, HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: f.project, timeout: 60000 })
  return { code: p.status, out: p.stdout, all: p.stdout + p.stderr }
}

describe('rules', { timeout: 120000 }, () => {
  it('lists what each AI reads, with the imports and the total, and changes nothing', () => {
    const f = createFakeHome()
    write(join(f.home, '.claude', 'rules', 'estilo.md'), 'Frases curtas.\n')
    write(join(f.project, 'CLAUDE.md'), '@guia.md @falta.md\n')
    write(join(f.project, 'guia.md'), 'g'.repeat(400))
    writeFileSync(join(f.home, '.claude', 'rules', 'ruim.md'), Buffer.from([0xc3, 0x28]))
    const before = snapshot(f.root)
    const r = run(f, ['rules'])
    expect(r.all).not.toMatch(/undefined|NaN/)
    expect(r.code).toBe(0)
    for (const name of ['Claude Code', 'Cursor', 'Codex']) expect(r.out).toContain(name)
    expect(r.out).toMatch(/rule\s+estilo\s+on/)
    expect(r.out).toMatch(/rule\s+ruim\s+unreadable/)
    expect(r.out).toMatch(/guia\.md: ~100 tokens/)
    expect(r.out).toMatch(/falta\.md: missing/)
    expect(r.out.match(/Instructions and rules always loaded: ~\d/g)).toHaveLength(3)
    const pt = run(f, ['rules', 'list', '--ai', 'claude'], 'pt')
    expect(pt.out).toContain('Instruções e regras sempre carregadas')
    expect(pt.out).not.toContain('Cursor')
    expect(snapshot(f.root)).toEqual(before)
  })

  it('lists the same with a policy that is not valid, in the project and in the computer: it only reads', () => {
    const f = createFakeHome()
    const plain = run(f, ['rules'])
    expect(plain.code).toBe(0)
    write(join(f.project, 'specialist-policy.json'), '{ broken')
    write(join(f.home, '.specialist-agent', 'policy.json'), '{"version": 9}')
    const before = snapshot(f.root)
    expect(run(f, ['rules'])).toEqual(plain)
    expect(snapshot(f.root)).toEqual(before)
  })

  it('refuses another action, a flag of the other action and an extra word', () => {
    const f = createFakeHome()
    for (const args of [['install'], ['list', '--yes'], ['unify', '--ai', 'claude'], ['unify', 'x'], ['list', '--all']]) expect(run(f, ['rules', ...args]).code, args.join(' ')).toBe(1)
  })

  it('unify shows the plan first, needs a yes and creates only what does not exist', () => {
    const f = createFakeHome()
    const file = join(f.project, 'CLAUDE.md')
    expect(run(f, ['rules', 'unify']).code).toBe(1)
    const dry = run(f, ['rules', 'unify', '--dry-run'])
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('@AGENTS.md')
    expect(() => readFileSync(file)).toThrow('ENOENT')
    expect(run(f, ['rules', 'unify', '--yes']).code).toBe(0)
    expect(readFileSync(file, 'utf8')).toBe('@AGENTS.md\n')
    expect(run(f, ['rules', 'unify', '--yes']).out).toContain('already reads AGENTS.md')
    writeFileSync(file, 'mine')
    const exists = run(f, ['rules', 'unify', '--yes'])
    expect(exists.code).toBe(0)
    expect(exists.out).toMatch(/already\s+exists/)
    expect(readFileSync(file, 'utf8')).toBe('mine')
  })

  it('a no in the question changes nothing', async () => {
    const f = createFakeHome()
    let asked = 0
    const answer = (yes: boolean) => async () => {
      asked++
      return yes
    }
    expect(await unify({}, { folder: f.project, home: f.home, confirm: answer(false) })).toBe(0)
    expect(existsSync(join(f.project, 'CLAUDE.md'))).toBe(false)
    expect(await unify({}, { folder: f.project, home: f.home, confirm: answer(true) })).toBe(0)
    expect(existsSync(join(f.project, 'CLAUDE.md'))).toBe(true)
    expect(asked).toBe(2)
  })
})
