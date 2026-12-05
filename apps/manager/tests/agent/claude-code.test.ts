// The Claude Code version: plugin commands on any version, and the "Atualizar o Claude" job (claude-code-version.md).
// Only fake commands: nothing here runs claude, npm, winget, brew or an elevated window, and no real home is touched.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { LINES, UPDATE_MS, ADMIN_MS, classifyClaudeUpdate, claudePathOk, createClaudeCode, elevatedUpdateScript, parseClaudeVersion, psQuote, shellStartScript, tailOf } from '../../src/agent/claude-code'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike, RunOptions } from '../../src/agent/exec'
import { createRpc } from '../../src/agent/rpc'
import { CLAUDE_CODE_MIN, type Lang } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

type Output = { code: number | null; out?: string; err?: string; missing?: boolean }
interface Call {
  cmd: string
  args: string[]
  opts: RunOptions
}

/** A fake runner: `answer` decides each output; every call is kept. `where` is the claude on the PATH. */
function fakeExec(answer: (cmd: string, args: string[]) => Output, where: () => string | null = () => '/fake/bin/claude') {
  const calls: Call[] = []
  const exec: ExecLike = {
    has: () => true,
    which: (cmd) => (cmd === 'claude' ? where() : null),
    tool: async (cmd, args = [], opts = {}) => {
      calls.push({ cmd, args, opts })
      const r = answer(cmd, args)
      if (r.out) opts.onData?.(r.out, 'out')
      if (r.err) opts.onData?.(r.err, 'err')
      return { code: r.code, out: r.out || '', err: r.err || '', missing: r.missing }
    },
    shell: async () => ({ code: 0, out: '', err: '' }),
    killAll() {},
  }
  return { exec, calls }
}

const ctxOf = () => createEnv({ home: tempFolder('sa-claude-code-'), os: 'linux', env: {} })
const versionOut = (v: string) => ({ code: 0, out: `${v} (Claude Code)\n` })
const isVersion = (args: string[]) => args[0] === '--version'
const plugins = (calls: Call[]) => calls.filter((c) => c.cmd === 'claude' && !isVersion(c.args)).map((c) => c.args.join(' '))

/** A claude of this version that answers each plugin command with `plugin`. */
function claudeAt(version: string, plugin: (args: string[]) => Output = () => ({ code: 0, out: '{"outcome":"ok"}' })) {
  const f = fakeExec((_cmd, args) => (isVersion(args) ? versionOut(version) : plugin(args)))
  const log: string[] = []
  return { ...f, claude: createClaude(ctxOf(), f.exec), log, onData: (s: string) => void log.push(s) }
}

describe('version read (claude-code-version.md R2)', () => {
  test('the first x.y.z of the output; anything else is null', () => {
    expect(parseClaudeVersion('2.1.29 (Claude Code)')).toBe('2.1.29')
    expect(parseClaudeVersion('2.1.268')).toBe('2.1.268')
    expect(parseClaudeVersion('2.1.300-beta.1 (Claude Code)\n')).toBe('2.1.300-beta.1')
    expect(parseClaudeVersion('garbage')).toBeNull()
    expect(parseClaudeVersion('')).toBeNull()
    expect(parseClaudeVersion(null)).toBeNull()
  })

  test('read once per process, again when the claude on the PATH changes or on refresh', async () => {
    let where = '/a/claude'
    const f = fakeExec((_c, args) => (isVersion(args) ? versionOut('2.1.29') : { code: 0, out: '' }), () => where)
    const claude = createClaude(ctxOf(), f.exec)
    const reads = () => f.calls.filter((c) => isVersion(c.args)).length
    expect(await claude.version()).toBe('2.1.29')
    await claude.setPlugin('p@m', true)
    await claude.uninstallPlugin('p@m')
    expect(reads()).toBe(1)
    expect(f.calls.find((c) => isVersion(c.args))!.opts.timeout).toBe(15000)
    where = '/b/claude'
    await claude.version()
    expect(reads()).toBe(2)
    await claude.version(true)
    expect(reads()).toBe(3)
    expect(claude.knownVersion()).toEqual({ version: '2.1.29', where: '/b/claude' })
  })

  test('no claude, a failing command or an unreadable output give null', async () => {
    for (const r of [{ code: null, missing: true }, { code: 1, err: 'boom' }, { code: 0, out: 'Claude Code' }]) {
      const f = fakeExec(() => r)
      expect(await createClaude(ctxOf(), f.exec).version()).toBeNull()
    }
  })
})

describe('plugin commands on any version (R4 to R9)', () => {
  test('--json from 2.1.268 and with an unknown version; without it below', async () => {
    for (const [v, json] of [['2.1.29', false], ['2.1.267', false], ['2.1.268', true], ['2.1.300', true], ['garbage', true]] as const) {
      const c = claudeAt(v)
      await c.claude.setPlugin('p@m', false)
      await c.claude.uninstallPlugin('p@m')
      await c.claude.updatePlugin('p@builtin')
      expect([v, plugins(c.calls)]).toEqual([v, ['plugin disable p@m', 'plugin uninstall p@m', 'plugin update p@builtin'].map((x) => (json ? x + ' --json' : x))])
    }
  })

  test('plugin update names the scope of a project, local or managed install; a user install goes without --scope (R1)', async () => {
    for (const [v, json] of [['2.1.29', false], ['2.1.300', true]] as const) {
      const c = claudeAt(v)
      for (const scope of [undefined, 'user', 'project', 'local', 'managed', 'evil --x']) await c.claude.updatePlugin('p@builtin', undefined, undefined, scope)
      const j = json ? ' --json' : ''
      expect(plugins(c.calls)).toEqual([
        `plugin update p@builtin${j}`,
        `plugin update p@builtin${j}`,
        `plugin update p@builtin --scope project${j}`,
        `plugin update p@builtin --scope local${j}`,
        `plugin update p@builtin --scope managed${j}`,
        `plugin update p@builtin${j}`,
      ])
    }
  })

  test('"unknown option --json": the same call again without it, and without it for the rest of the process', async () => {
    const c = claudeAt('not a version', (args) => (args.includes('--json') ? { code: 1, err: "error: unknown option '--json'" } : { code: 0, out: 'Successfully enabled plugin: p (scope: user)' }))
    expect((await c.claude.setPlugin('p@m', true, c.onData)).ok).toBe(true)
    await c.claude.setPlugin('p@m', false, c.onData)
    expect(plugins(c.calls)).toEqual(['plugin enable p@m --json', 'plugin enable p@m', 'plugin disable p@m'])
    expect(c.log.join('')).toContain(LINES.retryNoJson)
  })

  test('without --json, the exit code decides; the output stays in the log; an old version is named', async () => {
    const ok = claudeAt('2.1.29', () => ({ code: 0, out: 'Successfully uninstalled plugin: p (scope: user)' }))
    expect((await ok.claude.uninstallPlugin('p@m', ok.onData)).ok).toBe(true)
    const bad = claudeAt('2.1.29', () => ({ code: 1, err: 'Failed to uninstall plugin "p@m": not installed' }))
    const r = await bad.claude.uninstallPlugin('p@m', bad.onData)
    expect(r.ok).toBe(false)
    expect(r.out).toContain('Failed to uninstall plugin')
    const log = bad.log.join('')
    expect(log).toContain('Failed to uninstall plugin')
    expect(log).toContain(LINES.oldClaude('2.1.29'))
    expect(log).toContain('O Claude Code instalado (2.1.29) é mais antigo que a versão ' + CLAUDE_CODE_MIN)
    expect(log).toContain('"Update Claude" button')
    // At the minimum, a failure does not blame the version.
    const fresh = claudeAt(CLAUDE_CODE_MIN, () => ({ code: 1, out: '{"outcome":"failed"}' }))
    await fresh.claude.uninstallPlugin('p@m', fresh.onData)
    expect(fresh.log.join('')).not.toContain('mais antigo')
  })

  test('a plugin already where it was asked to be counts as done, with and without --json (R6)', async () => {
    const text = claudeAt('2.1.29', () => ({ code: 1, err: 'Plugin "p" is already enabled' }))
    expect((await text.claude.setPlugin('p@m', true)).ok).toBe(true)
    const json = claudeAt('2.1.300', () => ({ code: 1, out: '{"outcome":"failed","failureCode":"already_in_goal_state","alreadyInGoalState":true}' }))
    expect((await json.claude.setPlugin('p@m', false)).ok).toBe(true)
  })

  test('a command to approve on a claude without --accept-command: no approval, the step fails with the version (R7)', async () => {
    const shown = () => ({ code: 1, out: '{"outcome":"failed","shownCommand":{"command":"npm i x","sha256":"abc"}}' })
    const mid = claudeAt('2.1.269', (args) => (args[1] === 'marketplace' ? { code: 0 } : shown()))
    const r = await mid.claude.updatePlugin('p@m', mid.onData)
    expect(r.needsApproval).toBeUndefined()
    expect(r.ok).toBe(false)
    expect(mid.log.join('')).toContain(LINES.approvalTooOld('2.1.269'))
    expect(mid.log.join('')).toContain('o instalado é o 2.1.269')
    // From 2.1.271 the approval is offered, and the acceptance goes with --accept-command.
    const fresh = claudeAt('2.1.271', (args) => (args[1] === 'marketplace' ? { code: 0 } : shown()))
    expect((await fresh.claude.updatePlugin('p@m')).needsApproval).toEqual({ command: 'npm i x', sha256: 'abc' })
    await fresh.claude.updatePlugin('p@m', undefined, 'abc')
    expect(plugins(fresh.calls).at(-1)).toBe('plugin update p@m --json --accept-command abc')
    // Without --json: the output that says the command was only displayed.
    const old = claudeAt('2.1.29', (args) => (args[1] === 'marketplace' ? { code: 0 } : { code: 1, out: 'npm i x\nThe command was only displayed, not run.' }))
    const o = await old.claude.updatePlugin('p@m', old.onData)
    expect([o.ok, o.needsApproval]).toEqual([false, undefined])
    expect(old.log.join('')).toContain(LINES.approvalTooOld('2.1.29'))
  })

  test('a marketplace whose marketplace.json is gone: a line on the marketplace side, never the remove (R9)', async () => {
    const c = claudeAt('2.1.29', (args) => (args[1] === 'marketplace' ? { code: 1, err: 'Error: The marketplace.json file is no longer present in this repository' } : { code: 0 }))
    const r = await c.claude.updatePlugin('p@claude-community', c.onData)
    expect(r.ok).toBe(false)
    expect(plugins(c.calls)).toEqual(['plugin marketplace update claude-community'])
    const log = c.log.join('')
    expect(log).toContain(LINES.marketplaceGone('claude-community'))
    expect(log).toContain('O problema é do lado do marketplace')
    expect(log).toContain("on the marketplace's side")
    expect(log).not.toMatch(/marketplace remove/)
  })
})

describe('Update Claude (R10, R11)', () => {
  test('each reason of an update that stays below the minimum', () => {
    const at = (out: string, env = {}) => classifyClaudeUpdate({ out, version: '2.1.29', env })
    expect(classifyClaudeUpdate({ out: '', version: CLAUDE_CODE_MIN, env: {} })).toBe('updated')
    expect(at('Claude is up to date!')).toBe('package-manager')
    expect(at('npm error code EACCES')).toBe('permission')
    expect(at("EPERM: operation not permitted, rename 'C:\\Program Files\\nodejs'")).toBe('permission')
    expect(at('You do not have permission to write here')).toBe('permission')
    expect(at('EBUSY: resource busy or locked, unlink claude.exe')).toBe('busy')
    expect(at('Error: resource busy or locked')).toBe('busy')
    expect(at('anything', { DISABLE_UPDATES: '1' })).toBe('blocked')
    expect(at('Updates are off: DISABLE_UPDATES is set')).toBe('blocked')
    expect(at('Something else happened')).toBe('other')
    expect(tailOf('a\n\nb\nc', 2)).toEqual(['b', 'c'])
  })

  /** `versions`: what each `claude --version` read gives, in order (the last one repeats). */
  function updater({ versions = ['2.1.29'], update = { code: 0, out: '' } as Output, os = 'linux', env = {}, where = (): string | null => '/fake/bin/claude' } = {}) {
    let reads = 0
    const f = fakeExec((cmd, args) => {
      if (cmd === 'claude' && isVersion(args)) return versionOut(versions[Math.min(reads++, versions.length - 1)]!)
      if (cmd === 'claude' && args[0] === 'update') return update
      return { code: 0 }
    }, where)
    const claude = createClaude(ctxOf(), f.exec)
    const cc = createClaudeCode({ os, env, exec: f.exec, claude, now: () => new Date('2026-12-05T12:00:00Z') })
    const log: string[] = []
    const run = async (steps: ReturnType<typeof cc.updateSteps> | null) => {
      const r = await steps![0]!.run!((s) => void log.push(s), {} as never)
      return r?.ok
    }
    return { ...f, claude, cc, log, run }
  }

  test('runs claude update (5 minutes, output in the log) and reads the version again', async () => {
    const u = updater({ versions: ['2.1.29', '2.1.300'], update: { code: 0, out: 'Successfully updated from 2.1.29 to version 2.1.300' } })
    await u.claude.version()
    expect(u.cc.state()).toMatchObject({ version: '2.1.29', outdated: true, dir: '/fake/bin', result: null })
    expect(await u.run(u.cc.updateSteps('pt'))).toBe(true)
    const update = u.calls.find((c) => c.args[0] === 'update')!
    expect([update.cmd, update.args, update.opts.timeout]).toEqual(['claude', ['update'], UPDATE_MS])
    expect(u.calls.filter((c) => isVersion(c.args))).toHaveLength(2)
    expect(u.log.join('\n')).toContain('to version 2.1.300')
    expect(u.log.join('\n')).toContain(LINES.updated('2.1.300'))
    expect(u.cc.state()).toEqual({ version: '2.1.300', outdated: false, dir: '/fake/bin', result: { kind: 'updated', version: '2.1.300', at: '2026-12-05T12:00:00.000Z' } })
    // Nothing else ran: no npm, winget, brew or PowerShell.
    expect(u.calls.every((c) => c.cmd === 'claude')).toBe(true)
  })

  test('each failure kind becomes the result the window explains', async () => {
    const cases: [Output, Record<string, string>, string][] = [
      [{ code: 0, out: 'Claude is up to date!' }, {}, 'package-manager'],
      [{ code: 1, err: 'npm error code EACCES\nnpm error path /usr/local/lib/node_modules' }, {}, 'permission'],
      [{ code: 1, err: 'EBUSY: resource busy or locked' }, {}, 'busy'],
      [{ code: 1, err: 'update failed' }, { DISABLE_UPDATES: '1' }, 'blocked'],
      [{ code: 1, err: 'line 1\nline 2\nunexpected failure' }, {}, 'other'],
    ]
    for (const [update, env, kind] of cases) {
      const u = updater({ update, env })
      expect(await u.run(u.cc.updateSteps('en'))).toBe(false)
      expect([kind, u.cc.state().result?.kind]).toEqual([kind, kind])
      expect(u.log.join('\n')).toContain(LINES.stillOld('2.1.29'))
    }
    const other = updater({ update: { code: 1, err: 'line 1\nline 2\nunexpected failure' } })
    await other.run(other.cc.updateSteps('pt'))
    expect(other.cc.state().result?.tail).toEqual(['line 1', 'line 2', 'unexpected failure'])
  })

  test('"Verificar de novo" reads again; a failed update now at the minimum becomes updated', async () => {
    // Still old on the first check; the user then updates it by hand and checks again.
    const u = updater({ versions: ['2.1.29', '2.1.29', CLAUDE_CODE_MIN], update: { code: 1, err: 'EACCES' } })
    await u.run(u.cc.updateSteps('pt'))
    expect(u.cc.state().result?.kind).toBe('permission')
    expect(await u.cc.recheck()).toMatchObject({ version: '2.1.29', outdated: true, result: { kind: 'permission' } })
    expect(await u.cc.recheck()).toMatchObject({ version: CLAUDE_CODE_MIN, outdated: false, result: { kind: 'updated', version: CLAUDE_CODE_MIN } })
    expect(u.calls.filter((c) => isVersion(c.args))).toHaveLength(3)
  })
})

describe('Update as administrator on Windows (R12)', () => {
  test('the elevated command quotes the path as a PowerShell single-quoted string, twice', () => {
    expect(psQuote("it's")).toBe("'it''s'")
    const script = elevatedUpdateScript("C:\\Program Files\\it's\\claude.cmd")
    expect(script).toBe(shellStartScript('powershell.exe', `-NoProfile -NoExit -Command "& 'C:\\Program Files\\it''s\\claude.cmd' update"`, 'runas'))
    expect(script).toContain(`$si.FileName = 'powershell.exe'; $si.Arguments = '-NoProfile -NoExit -Command "& ''C:\\Program Files\\it''''s\\claude.cmd'' update"'; $si.UseShellExecute = $true; $si.Verb = 'runas';`)
    expect(script).toContain('[System.Diagnostics.Process]::Start($si)')
    expect(script).toContain('$e.NativeErrorCode -eq 1223) { exit 1223 }')
    expect(script).toContain('$p.WaitForExit()')
    // Start-Process loses the Win32 error in Windows PowerShell 5.1; the localized message is never read.
    expect(script).not.toMatch(/Start-Process|canceled|cancelad/i)
  })

  // A real powershell, no elevation: a file that does not exist fails with Win32 error 2, so the catch branch reaches the
  // Win32Exception and its NativeErrorCode (the same path a refused prompt, 1223, takes).
  test.skipIf(process.platform !== 'win32')('the start script reads the Win32 error code from a real failed start', () => {
    const missing = join(tempFolder('sa-claude-start-'), 'missing', 'nothing-here.exe')
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', shellStartScript(missing, '', '')], { encoding: 'utf8', windowsHide: true, timeout: 60e3 })
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/^Win32 error 2: /m)
  })

  test('only an existing file named claude, claude.cmd, claude.exe or claude.ps1', () => {
    const dir = tempFolder('sa-claude-path-')
    for (const name of ['claude', 'claude.cmd', 'claude.exe', 'claude.ps1', 'evil.cmd', 'claude.bat']) writeFileSync(join(dir, name), '')
    mkdirSync(join(dir, 'claude.exe.d'))
    expect(['claude', 'claude.cmd', 'claude.exe', 'claude.ps1'].every((n) => claudePathOk(join(dir, n)))).toBe(true)
    expect([join(dir, 'evil.cmd'), join(dir, 'claude.bat'), join(dir, 'missing', 'claude.cmd'), join(dir, 'claude.exe.d'), null].some((p) => claudePathOk(p))).toBe(false)
  })

  /** A Windows agent whose claude update failed with a permission error, with claude at `path`. */
  async function afterPermission(path: string | null, os = 'win', powershell: Output = { code: 0 }, after = '2.1.29') {
    let reads = 0
    const f = fakeExec((cmd, args) => {
      if (cmd === 'claude' && isVersion(args)) return versionOut(reads++ < 1 ? '2.1.29' : after)
      if (cmd === 'claude') return { code: 1, err: "EPERM: operation not permitted, mkdir 'C:\\Program Files\\nodejs\\node_modules'" }
      return powershell
    }, () => path)
    const claude = createClaude(ctxOf(), f.exec)
    const cc = createClaudeCode({ os, env: {}, exec: f.exec, claude })
    expect(cc.adminSteps('pt')).toBeNull()
    await cc.updateSteps('pt')[0]!.run!(() => undefined, {} as never)
    expect(cc.state().result?.kind).toBe('permission')
    return { ...f, cc }
  }

  test('offered only on Windows and only after a permission error', async () => {
    expect((await afterPermission('/x/claude', 'linux')).cc.adminSteps('pt')).toBeNull()
    expect((await afterPermission('/x/claude', 'mac')).cc.adminSteps('pt')).toBeNull()
    expect((await afterPermission('/x/claude', 'win')).cc.adminSteps('pt')).toHaveLength(1)
  })

  test('runs the exact elevated command for a path with spaces and a single quote, waits at most 15 minutes and reads the version again', async () => {
    const dir = join(tempFolder('sa-claude-admin-'), 'Program Files', "it's")
    mkdirSync(dir, { recursive: true })
    const path = join(dir, 'claude.cmd')
    writeFileSync(path, '')
    const w = await afterPermission(path, 'win', { code: 0 }, '2.1.300')
    const log: string[] = []
    expect(await w.cc.adminSteps('en')![0]!.run!((s) => void log.push(s), {} as never)).toEqual({ ok: true })
    const ps = w.calls.filter((c) => c.cmd === 'powershell')
    expect(ps).toHaveLength(1)
    expect(ps[0]!.args).toEqual(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', elevatedUpdateScript(path)])
    expect(ps[0]!.args.at(-1)).toContain(`-Command "& ''${path.replace(/'/g, "''''")}'' update"'`)
    expect(ps[0]!.opts.timeout).toBe(ADMIN_MS)
    expect(log).toContain(LINES.opening)
    expect(w.cc.state().result).toMatchObject({ kind: 'updated', version: '2.1.300' })
    // Read after claude update and again after the administrator window closed.
    expect(w.calls.filter((c) => isVersion(c.args))).toHaveLength(2)
  })

  test('a refused prompt (1223) and a window that closes with the old version', async () => {
    const dir = tempFolder('sa-claude-admin-')
    const path = join(dir, 'claude.exe')
    writeFileSync(path, '')
    const refused = await afterPermission(path, 'win', { code: 1223, err: 'A operação foi cancelada pelo usuário' })
    const log: string[] = []
    expect((await refused.cc.adminSteps('pt')![0]!.run!((s) => void log.push(s), {} as never))?.ok).toBe(false)
    expect(refused.cc.state().result?.kind).toBe('admin-refused')
    expect(log).toContain(LINES.refused)
    // After a refusal the button is still there; a window that closes without updating says so.
    const still = await afterPermission(path, 'win', { code: 0 })
    await still.cc.adminSteps('pt')![0]!.run!(() => undefined, {} as never)
    expect(still.cc.state().result?.kind).toBe('admin-still-old')
    expect(still.cc.adminSteps('pt')).toHaveLength(1)
  })

  test('PowerShell missing or not started: no window opened, so "other" with the copy command, never "the window closed"', async () => {
    const dir = tempFolder('sa-claude-admin-')
    const path = join(dir, 'claude.exe')
    writeFileSync(path, '')
    for (const ps of [{ code: null, missing: true }, { code: null }] as Output[]) {
      const w = await afterPermission(path, 'win', ps)
      const log: string[] = []
      expect((await w.cc.adminSteps('pt')![0]!.run!((s) => void log.push(s), {} as never))?.ok).toBe(false)
      expect(log).toContain(LINES.noPowershell)
      expect(log).not.toContain(LINES.refused)
      expect(w.cc.state().result).toMatchObject({ kind: 'other', version: '2.1.29', tail: [LINES.noPowershell] })
    }
  })

  test('a path that is not a claude file starts nothing', async () => {
    const dir = tempFolder('sa-claude-admin-')
    const path = join(dir, 'evil.cmd')
    writeFileSync(path, '')
    const w = await afterPermission(path, 'win')
    const log: string[] = []
    expect((await w.cc.adminSteps('pt')![0]!.run!((s) => void log.push(s), {} as never))?.ok).toBe(false)
    expect(w.calls.some((c) => c.cmd === 'powershell')).toBe(false)
    expect(log).toContain(LINES.badPath(path))
  })
})

describe('window calls (R10, R12)', () => {
  function rpcWith(cc: { installed: () => boolean; updateSteps: (l: Lang) => unknown[]; adminSteps: (l: Lang) => unknown[] | null }) {
    const added: { kind: string; title: string; steps: unknown[]; targets: string[] }[] = []
    let rechecks = 0
    const c = {
      claudeCode: cc,
      jobs: { add: (j: (typeof added)[number]) => (added.push(j), { id: 'j1', ...j }) },
      recheckClaude: async () => (rechecks++, { claudeCode: null }),
      detectHw: async () => null,
    }
    const rpc = createRpc({ c, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const call = (method: string, args: unknown[], confirmed: boolean) => rpc.call(method, args, { languages: [], confirmed })
    return { call, added, rechecks: () => rechecks }
  }

  test('Update Claude and Update as administrator ask for the window key; checking again does not', async () => {
    const r = rpcWith({ installed: () => true, updateSteps: () => [{ k: 'fn' }], adminSteps: () => [{ k: 'fn' }] })
    await expect(r.call('claudeUpdate', [], false)).rejects.toMatchObject({ name: 'NeedsConfirmation', stored: false })
    await expect(r.call('claudeUpdateAdmin', [], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(r.added).toEqual([])
    await r.call('claudeUpdate', [], true)
    await r.call('claudeUpdateAdmin', [], true)
    expect(r.added.map((j) => [j.kind, j.title, j.targets])).toEqual([
      ['claude-update', 'Atualizar o Claude Code', ['claude']],
      ['claude-update', 'Atualizar o Claude Code como administrador', ['claude']],
    ])
    await r.call('claudeCheck', [], false)
    await r.call('hw', [true], false)
    expect(r.rechecks()).toBe(2)
  })

  test('without claude there is nothing to update; the administrator update not offered returns null', async () => {
    const r = rpcWith({ installed: () => false, updateSteps: () => [{ k: 'fn' }], adminSteps: () => null })
    expect(await r.call('claudeUpdate', [], true)).toBeNull()
    expect(await r.call('claudeUpdateAdmin', [], true)).toBeNull()
    expect(r.added).toEqual([])
  })

  test('a call that tries to pass its own command or path is ignored: the agent builds the command alone', async () => {
    const dir = tempFolder('sa-claude-admin-')
    const path = join(dir, 'claude.cmd')
    writeFileSync(path, '')
    let reads = 0
    const f = fakeExec((cmd, args) => {
      if (cmd === 'claude' && isVersion(args)) return versionOut(reads++ < 1 ? '2.1.29' : CLAUDE_CODE_MIN)
      if (cmd === 'claude') return { code: 1, err: 'EACCES' }
      return { code: 0 }
    }, () => path)
    const cc = createClaudeCode({ os: 'win', env: {}, exec: f.exec, claude: createClaude(ctxOf(), f.exec) })
    await cc.updateSteps('pt')[0]!.run!(() => undefined, {} as never)
    const r = rpcWith(cc as never)
    await r.call('claudeUpdateAdmin', ['calc.exe', { path: 'C:\\evil\\claude.cmd', command: 'Remove-Item C:\\' }], true)
    const step = r.added[0]!.steps[0] as { run: (log: (s: string) => void, job: never) => Promise<unknown> }
    await step.run(() => undefined, {} as never)
    const script = f.calls.find((c) => c.cmd === 'powershell')!.args.at(-1)!
    expect(script).toBe(elevatedUpdateScript(path))
    expect(script).not.toMatch(/calc\.exe|evil|Remove-Item/)
  })
})
