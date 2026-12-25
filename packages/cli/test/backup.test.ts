// `backup` in the terminal (docs/specs/core/git-backup.md): the real program and the real git, over fake home folders and
// a bare repository in a temporary folder. What goes in and comes out is tested in packages/core/test/git-backup.test.ts.
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createContextController, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { systemGit } from '@specialist-agent/core/node/git-backup'
import { createFakeHome, skill, snapshot, write } from './small-home.ts'
import { removeTree } from './temp-folder.ts'
import { backup } from '../src/commands/backup.ts'
import { loadCliCatalog } from '../src/context.ts'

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
    const known = { catalog: () => loadCliCatalog().publicCatalog, privateUnread: () => false, policies: () => [] }
    expect(await backup(() => f.ctl, ['push', url], {}, { ...known, git, confirm: async () => false })).toBe(0)
    expect(f.git('-C', url, 'for-each-ref')).toBe('')
    expect(await backup(() => f.ctl, ['push', url], {}, { ...known, git, confirm: async () => true })).toBe(0)
    expect(f.git('-C', url, 'for-each-ref')).toContain('refs/heads/')
  })

  it('push keeps the private catalog here; pull stops on an invalid policy and leaves out what a policy refuses', () => {
    const a = computer()
    write(join(a.home, '.claude', 'skills', 'acme-review', 'SKILL.md'), skill('acme-review', 'How Acme reviews.'))
    const own = join(a.home, '.specialist-agent', 'private-catalog')
    write(join(own, 'config.json'), JSON.stringify({ version: 1, url: 'https://git.example.test/acme/catalog', commit: '', connector: false }))
    const items = [{ id: 'acme-review', name: 'Acme review', repo: 'acme/review-skill', kind: 'skill', env: ['ccpc'], sub: 'Our rules', i: { t: 'skilldir', url: 'https://github.com/acme/review-skill', dir: 'acme-review' } }]
    write(join(own, 'catalog.json'), JSON.stringify({ version: 1, items, packs: [] }))
    a.ctl.store(['claude:skill:acme-review', 'claude:skill:caveman'], { ai: 'claude', noRouter: true })
    const url = join(a.root, 'copia.git')
    a.git('init', '--bare', '--quiet', '-b', 'main', url)
    const sent = a.run('push', url, '--yes')
    expect(sent.code, sent.all).toBe(0)
    expect(sent.out).toContain('claude:skill:acme-review: is from a private catalog')
    expect(a.git('-C', url, 'log', '-p', '--all', '--text')).not.toMatch(/acme/i)
    write(join(own, 'catalog.json'), '{ broken')
    const unread = a.run('push', '--yes')
    expect(unread.code).toBe(1)
    expect(unread.all).toContain('private update')

    const b = computer()
    removeTree(join(b.home, '.claude', 'skills', 'caveman'))
    const policy = join(b.project, 'specialist-policy.json')
    write(policy, '{ broken')
    const before = snapshot(b.home)
    const stopped = b.run('pull', url, '--yes')
    expect(stopped.code).toBe(1)
    expect(stopped.all).toContain('The policy has problems')
    expect(snapshot(b.home)).toEqual(before)
    write(policy, JSON.stringify({ version: 1, forbidden: { items: ['caveman'] } }))
    const pulled = b.run('pull', url, '--yes')
    expect(pulled.code).toBe(1)
    expect(pulled.all).toMatch(/refused by the policy \(1\)[\s\S]*claude:skill:caveman/)
    expect(b.ctl.library.read().stored).toEqual([])
    expect(existsSync(join(b.home, '.claude', 'skills', 'caveman'))).toBe(false)

    // The next send from here leaves the refused item where it is.
    b.ctl.store(['claude:skill:sql-helper'], { ai: 'claude', noRouter: true })
    write(policy, '{ broken')
    const halted = b.run('push', '--yes')
    expect(halted.code).toBe(1)
    expect(halted.all).toContain('The policy has problems')
    write(policy, JSON.stringify({ version: 1, forbidden: { items: ['caveman'] } }))
    const next = b.run('push', '--yes')
    expect(next.code, next.all).toBe(0)
    expect(next.out).toContain("claude:skill:caveman: kept: your team's policy does not allow it here")
    expect(next.out).not.toContain('Goes out')
    expect(b.git('-C', url, 'ls-tree', '-r', '--name-only', 'main')).toMatch(/skill\/caveman\/[\s\S]*skill\/sql-helper\//)
    expect(b.run('push', '--yes').out).toMatch(/caveman: kept[\s\S]*up to date/)
  })
})
