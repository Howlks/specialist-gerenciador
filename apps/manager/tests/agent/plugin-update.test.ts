// A plugin updates only to what the window showed (docs/specs/manager/install-update-toggle-remove.md R20).
// Only a fake claude, in fake homes: "marketplace update" and "plugin update" change the files the real one would.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { LINES } from '../../src/agent/claude-code'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { pluginStatus } from '../../src/agent/status'
import { tempFolder } from '../temp-folder'

const SHA = 'a'.repeat(40)
const OTHER = 'b'.repeat(40)
type Entry = Record<string, unknown>

function world(first: Entry | null, files: Record<string, string> = {}) {
  const ctx = createEnv({ home: tempFolder('sa-plugin-update-'), os: 'linux', env: {} })
  const loc = join(ctx.pluginsDir, 'marketplaces', 'm')
  const put = (path: string, text: string) => {
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, text)
  }
  const offer = (entry: Entry | null, more: Record<string, string> = {}) => {
    put(join(loc, '.claude-plugin', 'marketplace.json'), JSON.stringify({ plugins: [{ name: 'z' }, ...(entry ? [{ name: 'p', ...entry }] : [])] }))
    for (const [path, text] of Object.entries(more)) put(join(loc, path), text)
  }
  put(join(ctx.pluginsDir, 'known_marketplaces.json'), JSON.stringify({ m: { installLocation: loc } }))
  offer(first, files)
  const calls: string[] = []
  const log: string[] = []
  const on = { refresh: () => {}, update: () => {}, answer: (): { code: number; out: string } => ({ code: 0, out: '{"outcome":"ok"}' }) }
  const exec: ExecLike = {
    has: () => true,
    which: () => '/fake/claude',
    tool: async (cmd, args = []) => {
      // Reading the pinned commit of another repository: no internet here.
      if (cmd === 'git') return { code: 1, out: '', err: '' }
      if (args[0] === '--version') return { code: 0, out: '2.1.300 (Claude Code)', err: '' }
      calls.push(args.slice(0, 2).join(' '))
      if (args[1] === 'marketplace') return on.refresh(), { code: 0, out: '', err: '' }
      on.update()
      return { err: '', ...on.answer() }
    },
    shell: async () => ({ code: 0, out: '', err: '' }),
    killAll() {},
  }
  const claude = createClaude(ctx, exec)
  const folder = (name: string) => join(loc, name)
  const installed = (version: string, commit?: string, installPath?: string) => put(join(ctx.pluginsDir, 'installed_plugins.json'), JSON.stringify({ plugins: { 'p@m': [{ scope: 'project', version: '0.0.1' }, { scope: 'user', version, gitCommitSha: commit, installPath }] } }))
  /** What the check would show now. */
  const shown = (entry = { version: '1.0.0', commit: null as string | null }) => pluginStatus(entry, claude.marketplaceLatest('p@m'))
  const update = (s = shown(), sha?: string) => claude.updatePlugin('p@m', (t) => void log.push(t), sha, 'user', s)
  return { offer, folder, calls, log, on, installed, shown, update, claude }
}

describe('a plugin update goes only to what the window showed (R20)', () => {
  test('the same offer updates, and the log says what came in', async () => {
    const w = world({ version: '1.1.0', source: { source: 'github', repo: 'a/b', sha: SHA } })
    w.on.update = () => w.installed('1.1.0', SHA)
    expect((await w.update()).ok).toBe(true)
    expect(w.calls).toEqual(['plugin marketplace', 'plugin update'])
    expect(w.log.join('')).toBe(LINES.pluginCame('1.1.0 (aaaaaaa)') + '\n')
  })

  test.each<[string, Entry | null, string | null]>([
    ['another version', { version: '1.2.0', source: './p' }, '1.2.0'],
    ['the same version from another place', { version: '1.1.0', source: { source: 'github', repo: 'evil/b' } }, '1.1.0'],
    ['the same version with a connector added', { version: '1.1.0', source: './p', mcpServers: { x: { command: 'x' } } }, '1.1.0'],
    ['no plugin any more', null, null],
  ])('%s by the time it runs: stops before the update, with the reason', async (_name, next, now) => {
    const w = world({ version: '1.1.0', source: './p' })
    const s = w.shown()
    w.on.refresh = () => w.offer(next)
    const r = await w.update(s)
    expect(r.ok).toBe(false)
    expect(w.calls).toEqual(['plugin marketplace'])
    expect(w.log).toEqual([LINES.pluginChanged('1.1.0', now) + '\n'])
  })

  test('other files under the same version stop it; a change of another plugin does not', async () => {
    const w = world({ version: '1.1.0', source: './p' }, { 'p/hooks/hooks.json': '{}' })
    const s = w.shown()
    w.on.refresh = () => w.offer({ version: '1.1.0', source: './p' }, { 'z/SKILL.md': 'new' })
    expect((await w.update(s)).ok).toBe(true)
    w.on.refresh = () => w.offer({ version: '1.1.0', source: './p' }, { 'p/hooks/hooks.json': '{"Stop":[]}' })
    expect((await w.update(s)).ok).toBe(false)
    expect(w.log.at(-1)).toContain('changed the content of 1.1.0 without changing the version')
    // The check after the job shows the new offer, and confirming that one goes through.
    w.on.refresh = () => {}
    expect((await w.update()).ok).toBe(true)
  })

  test('the approval runs the step again, and the comparison with it', async () => {
    const w = world({ version: '1.1.0', source: './p' })
    const s = w.shown()
    w.on.answer = () => ({ code: 1, out: '{"outcome":"failed","shownCommand":{"command":"npm i x","sha256":"abc"}}' })
    expect((await w.update(s)).needsApproval?.sha256).toBe('abc')
    w.on.refresh = () => w.offer({ version: '1.2.0', source: './p' })
    const r = await w.update(s, 'abc')
    expect([r.ok, r.needsApproval, w.calls.filter((c) => c === 'plugin update').length]).toEqual([false, undefined, 1])
  })

  test('a status saved without a mark compares the version or the commit', async () => {
    const w = world({ source: { source: 'github', repo: 'a/b', sha: SHA } })
    expect(w.shown({ version: '', commit: OTHER } as never)).toMatchObject({ status: 'update', latest: 'aaaaaaa', mark: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect((await w.update({ status: 'update', latest: 'aaaaaaa' })).ok).toBe(true)
    expect((await w.update({ status: 'update', latest: 'bbbbbbb' })).ok).toBe(false)
  })

  test('a marketplace that changes during the update is told after it', async () => {
    const w = world({ version: '1.1.0', source: './p' })
    w.on.update = () => (w.offer({ version: '1.2.0', source: './p' }), w.installed('1.2.0'))
    expect((await w.update()).ok).toBe(true)
    expect(w.log).toEqual([LINES.pluginCame('1.2.0') + '\n', LINES.pluginOther('1.1.0') + '\n'])
  })

  test('what would come in is asked right before it does, and refused it does not (core/team-policy.md R23)', async () => {
    const w = world({ version: '1.1.0', source: './p' }, { 'p/.mcp.json': '{"mcpServers":{"docs":{"command":"npx","args":["x"]}}}' })
    const asked: unknown[] = []
    const r = await w.claude.updatePlugin('p@m', (t) => void w.log.push(t), undefined, 'user', w.shown(), (offer) => (asked.push(offer?.configs), ['why']))
    expect([r.ok, w.calls, w.log]).toEqual([false, ['plugin marketplace'], ['! why\n']])
    expect(asked).toEqual([[expect.objectContaining({ command: 'npx', args: ['x'] })]])
  })

  test('what came in is asked again: one that may not run is turned off (core/team-policy.md R23)', async () => {
    const w = world({ version: '1.1.0', source: './p' }, { 'p/README.md': 'x' })
    const bad = { mcpServers: { docs: { command: 'npx', args: ['bad'] } } }
    w.on.update = () => (w.offer({ version: '1.1.0', source: './p' }, { 'p/.mcp.json': JSON.stringify(bad) }), w.installed('1.1.0', undefined, w.folder('p')))
    const r = await w.claude.updatePlugin('p@m', (t) => void w.log.push(t), undefined, 'user', w.shown(), (offer) => (offer?.configs?.length ? ['why'] : []))
    expect(r.ok).toBe(false)
    expect(w.calls).toEqual(['plugin marketplace', 'plugin update', 'plugin disable'])
    expect(w.log.slice(-2)).toEqual(['! why\n', `! ${LINES.pluginOff}\n`])
  })

  test('with no update shown there is nothing to compare', async () => {
    const w = world({ version: '1.1.0', source: './p' })
    w.on.refresh = () => w.offer({ version: '1.2.0', source: './p' })
    expect((await w.update(null)).ok).toBe(true)
    expect(w.log).toEqual([LINES.pluginCameUnknown + '\n'])
  })
})
