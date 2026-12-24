// `backup` in the terminal (docs/specs/core/git-backup.md): the real program and the real git, over fake home folders and
// a bare repository in a temporary folder. What goes in and comes out is tested in packages/core/test/git-backup.test.ts.
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createContextController, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { systemGit } from '@specialist-agent/core/node/git-backup'
import { createFakeHome, snapshot } from './small-home.ts'
import { backup } from '../src/commands/backup.ts'

useManagerLanguage()
const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function computer() {
  const f = createFakeHome()
  const gitconfig = join(f.root, 'gitconfig')
  writeFileSync(gitconfig, '[user]\n\tname = Ana\n\temail = ana@example.com\n')
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: 'en', HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '', GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' }
  const run = (...args: string[]) => {
    const p = spawnSync(process.execPath, [MAIN, 'backup', ...args], { encoding: 'utf8', env, cwd: f.project, timeout: 120000 })
    return { code: p.status, out: p.stdout, all: p.stdout + p.stderr }
  }
  const git = (...args: string[]) => spawnSync('git', args, { encoding: 'utf8', env }).stdout
  const ctl = createContextController({ home: f.home, project: null, env: {}, catalog: null })
  return { ...f, env, run, git, ctl }
}
const config = (f: { home: string }) => join(f.home, '.specialist-agent', 'git-backup.json')

describe('backup', { timeout: 240000 }, () => {
  it('push shows the plan and needs a yes; pull reads it on another computer; history lists the sends', () => {
    const a = computer()
    a.ctl.store(['claude:skill:sql-helper'], { ai: 'claude', noRouter: true })
    const url = join(a.root, 'copia.git')
    a.git('init', '--bare', '--quiet', '-b', 'main', url)

    expect(a.run('history').out).toContain('There is no backup yet')
    expect(a.run('push').all).toContain('Give the address')
    const noTerminal = a.run('push', url)
    expect(noTerminal.code).toBe(1)
    expect(noTerminal.all).toContain('--yes')
    const dry = a.run('push', url, '--dry-run')
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('claude:skill:sql-helper')
    expect(dry.out).toMatch(/library\/claude\/skill\/sql-helper\/SKILL\.md/)
    expect(existsSync(config(a))).toBe(false)
    expect(a.git('-C', url, 'for-each-ref')).toBe('')

    const sent = a.run('push', url, '--yes')
    expect(sent.all).toContain('Sent: 1 item and')
    expect(sent.code).toBe(0)
    expect(a.run('push', '--yes').out).toContain('up to date')
    expect(a.run('history').out).toMatch(/backup: 1 item, 0 profiles\r?\n\s+\+ claude:skill:sql-helper/)

    const b = computer()
    b.ctl.store(['claude:skill:sql-helper'], { ai: 'claude', noRouter: true })
    expect(b.run('pull', url, '--yes').out).toContain('Nothing new to bring')
    const before = snapshot(b.home)
    expect(b.run('push', join(a.root, 'outra.git'), '--yes').all).toContain('already uses another repository')
    expect(snapshot(b.home)).toEqual(before)
  })

  it('refuses a missing or unknown action, an address with a password and flags of another action', () => {
    const f = computer()
    const before = snapshot(f.home)
    for (const args of [[], ['send'], ['history', 'x'], ['push', '--all'], ['history', '--yes'], ['push', 'a', 'b'], ['push', 'https://ana:segredo@h/x'], ['push', 'http://h/x']]) expect(f.run(...args).code, args.join(' ')).toBe(1)
    expect(f.run('push', 'https://ana:segredo@h/x').all).not.toContain('segredo')
    expect(snapshot(f.home)).toEqual(before)
  })

  it('a no in the question leaves the repository as it is', async () => {
    const f = computer()
    f.ctl.store(['claude:skill:sql-helper'], { ai: 'claude', noRouter: true })
    const url = join(f.root, 'copia.git')
    f.git('init', '--bare', '--quiet', url)
    const git = systemGit(f.env)
    expect(await backup(() => f.ctl, ['push', url], {}, { git, confirm: async () => false })).toBe(0)
    expect(f.git('-C', url, 'for-each-ref')).toBe('')
    expect(await backup(() => f.ctl, ['push', url], {}, { git, confirm: async () => true })).toBe(0)
    expect(f.git('-C', url, 'for-each-ref')).toContain('refs/heads/')
  })
})
