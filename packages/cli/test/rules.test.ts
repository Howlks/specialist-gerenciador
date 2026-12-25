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
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: lang, HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', GEMINI_CLI_HOME: '', OPENCODE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', SPECIALIST_CATALOG_URL: '' }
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
    for (const args of [['dance'], ['install'], ['remove'], ['install', 'a.md', 'b.md'], ['list', '--project'], ['unify', '--project'], ['list', '--yes'], ['unify', '--ai', 'claude'], ['unify', 'x'], ['list', '--all']]) expect(run(f, ['rules', ...args]).code, args.join(' ')).toBe(1)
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

  it('installs a rule in every AI and takes it out, with the text of the person as it was', () => {
    const f = createFakeHome()
    write(join(f.project, 'style.md'), '---\ndescription: d\n---\nShort answers.\n')
    const before = snapshot(f.root)
    const install = ['rules', 'install', 'style.md', '--ai', 'all']
    const stop = run(f, install)
    expect(stop.code).toBe(1)
    expect(stop.all).toContain('--yes')
    const dry = run(f, [...install, '--dry-run'])
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('| Short answers.')
    expect(dry.out).toMatch(/Cursor: keeps/)
    expect(run(f, ['rules', 'install', 'style.md', '--ai', 'cursor', '--yes']).code).toBe(1)
    expect(run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes']).code).toBe(1)
    expect(snapshot(f.root)).toEqual(before)

    const done = run(f, [...install, '--yes'], 'pt')
    expect(done.code, done.all).toBe(0)
    expect(done.out).toContain('Vai instalar a regra style')
    expect(run(f, ['rules']).out).toMatch(/rule\s+style\s+on/)
    expect(run(f, [...install, '--yes']).out).toContain('already installed')
    const out = run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes'])
    expect(out.code, out.all).toBe(0)
    const after = Object.fromEntries(Object.entries(snapshot(f.root)).filter(([k]) => !k.startsWith('home/.specialist-agent/removed/')))
    expect(after).toEqual(before)
  })

  it('reaches the other AIs with --ai all, and says which sessions of VS Code read the file', () => {
    const f = createFakeHome()
    for (const file of ['.gemini/config/mcp_config.json', '.gemini/settings.json', '.copilot/mcp-config.json', '.config/opencode/opencode.json']) write(join(f.home, file), '{}\n')
    write(join(f.project, 'style.md'), 'Short answers.\n')
    const files = ['.gemini/config/rules/style.md', '.gemini/GEMINI.md', '.copilot/copilot-instructions.md', '.config/opencode/AGENTS.md']
    const done = run(f, ['rules', 'install', 'style.md', '--ai', 'all', '--yes'])
    expect(done.code, done.all).toBe(0)
    for (const name of ['Antigravity', 'Gemini CLI', 'VS Code', 'OpenCode']) expect(done.out).toContain(name)
    expect(done.out).toMatch(/older\s+VS\s+Code\s+sessions/)
    for (const file of files) expect(readFileSync(join(f.home, file), 'utf8')).toContain('Short answers.')
    expect(run(f, ['rules', 'install', 'style.md', '--ai', 'vscode', '--project', '--yes']).out).not.toMatch(/older\s+VS\s+Code/)
    expect(run(f, ['rules', 'remove', 'style', '--ai', 'all', '--yes']).code).toBe(0)
    for (const file of files) expect(existsSync(join(f.home, file))).toBe(false)
  })

  it('does not install a rule that is stored in the library', () => {
    const f = createFakeHome()
    write(join(f.project, 'style.md'), 'Short answers.\n')
    expect(run(f, ['rules', 'install', 'style.md', '--yes']).code).toBe(0)
    const store = run(f, ['library', 'store', 'style'])
    expect(store.code, store.all).toBe(0)
    const again = run(f, ['rules', 'install', 'style.md', '--yes'])
    expect(again.code).toBe(1)
    expect(again.all).toContain('library return style')
    expect(existsSync(join(f.home, '.claude', 'rules', 'style.md'))).toBe(false)
  })

  it('the team policy decides by the name of the rule, and an invalid one stops both', () => {
    const f = createFakeHome()
    const policy = (p: object) => write(join(f.project, 'specialist-policy.json'), JSON.stringify({ version: 1, ...p }))
    write(join(f.project, 'style.md'), 'Short answers.\n')
    const go = (...args: string[]) => run(f, ['rules', ...args, '--yes'])
    const own = join(f.home, '.claude', 'rules', 'style.md')
    for (const p of [{ forbidden: { items: ['style'] } }, { allowed: { items: ['other'], owners: ['howlks'] } }, { version: 9 }]) {
      policy(p)
      expect(go('install', 'style.md').code).toBe(1)
      expect(existsSync(own)).toBe(false)
    }
    policy({ allowed: { items: ['style'] }, required: ['style'] })
    expect(go('install', 'style.md').code).toBe(0)
    const held = go('remove', 'style')
    expect(held.code).toBe(1)
    expect(held.all).toContain('requires')
    policy({ version: 9 })
    expect(go('remove', 'style').code).toBe(1)
    expect(existsSync(own)).toBe(true)
    policy({ forbidden: { items: ['style'] } })
    expect(go('remove', 'style').code).toBe(0)
    expect(existsSync(own)).toBe(false)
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
