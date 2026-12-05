// specialist-agent report (spec core/security-report.md): output, file, exit code, --ai and --json, on a fake home with a
// fake managed policy. A fake fetch that fails proves no network request goes out; the fake home is the same afterwards.
// The real ~/.claude, ~/.claude.json, ~/.cursor, ~/.codex and ~/.specialist-agent are not touched.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { createFakeHome, snapshot, write } from '../../core/test/fake-home.ts'
import { FAKE_KEYS, createReportHome, expectNothingPrivate, reportCatalog, reportController, type ReportHome } from '../../core/test/report-home.ts'
import { UsageError, checkFlags, parseArgs } from '../src/args.ts'
import { report } from '../src/commands/report.ts'

useManagerLanguage()

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

/** Runs `report` in this process on the fake home, with a fetch that fails and counts. */
async function runReport(f: ReportHome, argv: string[], { catalog = reportCatalog() } = {}) {
  const fetch = vi.fn(async () => {
    throw new Error('sem rede no teste')
  })
  vi.stubGlobal('fetch', fetch)
  const { flags } = parseArgs(argv)
  checkFlags('report', flags)
  let out = ''
  const log: string[] = []
  const code = await report(flags, {
    home: f.home,
    cwd: f.projeto,
    version: '3.6.0',
    open: (_c, project) => reportController(f, catalog, project),
    out: (t) => void (out += t),
    log: (l) => void log.push(l),
  })
  return { code, out, log: log.join('\n'), fetch }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('report in the terminal (security-report.md R1, R6, R8)', () => {
  it('text in the terminal, exit 2 with a plain-text secret, nothing private, no network, same files afterwards', async () => {
    const f = createReportHome()
    const before = snapshot(f.raiz)
    const r = await runReport(f, [])
    expect(r.code).toBe(2)
    expect(r.out).toContain('Relatório de segurança do Specialist Agent')
    expect(r.out).toContain('Versão: 3.6.0')
    expect(r.out).toContain('segredo em texto puro')
    expect(r.out).toContain('Ganchos do Claude Code')
    expect(r.out).toContain('bypassPermissions ligado')
    expect(r.out).toContain('ampla')
    expect(r.out).toContain('não lido')
    expect(r.log).toContain('Saída 2')
    expectNothingPrivate([r.out, r.log], f)
    expect(r.fetch).not.toHaveBeenCalled()
    expect(snapshot(f.raiz)).toEqual(before)
  })

  it('--no-fail always exits with 0', async () => {
    const f = createReportHome()
    expect((await runReport(f, ['--no-fail'])).code).toBe(0)
  })

  it('exit 0 with no item at risk and no plain-text secret, even with bypassPermissions and a broad rule', async () => {
    const f = { ...createFakeHome(), managed: '' }
    write(join(f.home, '.claude', 'settings.json'), { permissions: { defaultMode: 'bypassPermissions', allow: ['Bash'] } })
    f.managed = join(f.raiz, 'no-managed-policy.json')
    const catalog = { ...reportCatalog(), itens: reportCatalog().itens.filter((i) => i.id !== 'sql-helper') }
    const r = await runReport(f, [], { catalog })
    expect(r.out).toContain('bypassPermissions')
    expect(r.code).toBe(0)
  })

  it('--ai: only that AI', async () => {
    const f = createReportHome()
    const r = await runReport(f, ['--ai', 'codex', '--json'])
    const json = JSON.parse(r.out)
    expect(new Set([...json.fromCatalog, ...json.outside].map((i: { ai: string }) => i.ai))).toEqual(new Set(['codex']))
    expect(json.hooks).toEqual([])
  })

  it('--json: only JSON on the output, with English keys, the hooks and the signals; --update messages go to the log', async () => {
    const f = createReportHome()
    const r = await runReport(f, ['--json', '--update'])
    const json = JSON.parse(r.out)
    expect(Object.keys(json)).toEqual(['date', 'version', 'catalogDate', 'fromCatalog', 'atRisk', 'outside', 'signals', 'hooks', 'permissions', 'bypass', 'unreadable'])
    // The catalog date is the loaded catalog's (the terminal's own here; the fake controller links to the test catalog).
    expect(json.catalogDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(json.signals.some((s: { kind: string; item: string }) => s.kind === 'secret' && s.item === 'hook PreToolUse')).toBe(true)
    expect(json.permissions.some((p: { rule: string; broad: boolean }) => p.rule === 'Bash' && p.broad)).toBe(true)
    expect(r.code).toBe(2)
    expectNothingPrivate([r.out], f)
  })

  it('--update makes one request, for the catalog, and nothing else (R1)', async () => {
    vi.stubEnv('SPECIALIST_CATALOG_URL', 'https://catalog.example.test/catalog.json')
    try {
      const f = createReportHome()
      const r = await runReport(f, ['--json', '--update'])
      // The fake fetch fails, so nothing is saved and the loaded catalog is used.
      expect(r.fetch).toHaveBeenCalledTimes(1)
      expect(String((r.fetch.mock.calls[0] as unknown as [unknown])[0])).toBe('https://catalog.example.test/catalog.json')
      expect(r.log).toContain('Não consegui atualizar o catálogo')
      expect(r.code).toBe(2)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('--file writes Markdown; a file already there is only replaced with --overwrite', async () => {
    const f = createReportHome()
    const first = await runReport(f, ['--file', 'relatorio.md'])
    const file = join(f.projeto, 'relatorio.md')
    const md = readFileSync(file, 'utf8')
    expect(md).toMatch(/^# Relatório de segurança do Specialist Agent/)
    expect(md).toContain('## Ganchos do Claude Code')
    expect(md).not.toContain(FAKE_KEYS.github)
    expectNothingPrivate([md], f)
    // The saved line shows the path (with ~ under the home folder), never a secret.
    expect(first.log).toContain('relatorio.md')
    expect(first.log).not.toContain(FAKE_KEYS.github)

    writeFileSync(file, 'meu arquivo')
    await expect(runReport(f, ['--file', 'relatorio.md'])).rejects.toMatchObject({ userInput: true, message: expect.stringMatching(/já existe/) })
    expect(readFileSync(file, 'utf8')).toBe('meu arquivo')
    await runReport(f, ['--file', 'relatorio.md', '--overwrite'])
    expect(readFileSync(file, 'utf8')).toMatch(/^# Relatório de segurança/)
  })

  it('without --file, nothing goes to disk; usage errors for --overwrite alone and --file with --json', async () => {
    const f = createReportHome()
    const before = snapshot(f.raiz)
    await runReport(f, ['--json'])
    expect(snapshot(f.raiz)).toEqual(before)
    await expect(runReport(f, ['--overwrite'])).rejects.toThrow(UsageError)
    await expect(runReport(f, ['--file', 'r.md', '--json'])).rejects.toThrow(UsageError)
    expect(existsSync(join(f.projeto, 'r.md'))).toBe(false)
    expect(() => checkFlags('report', { measure: true })).toThrow(UsageError)
  })
})

describe('report through the real terminal', { timeout: 60000 }, () => {
  const run = (f: { home: string; projeto: string }, ...args: string[]) => {
    const env = { ...process.env, NO_COLOR: '1', HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '', SPECIALIST_LANG: '' }
    const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: f.projeto, timeout: 60000 })
    return { code: p.status, out: p.stdout, err: p.stderr }
  }

  // Only Cursor here: reading Claude Code also reads the machine's managed policy (/etc/claude-code, ProgramData), which a
  // spawned terminal cannot replace. The in-process tests above read Claude Code with a fake managed policy.
  it('exit codes 2, 0 with --no-fail and 1 with an argument; Portuguese by default', () => {
    const f = createReportHome()
    const r = run(f, 'report', '--ai', 'cursor')
    expect(r.code).toBe(2)
    expect(r.out).toContain('Relatório de segurança do Specialist Agent')
    expectNothingPrivate([r.out, r.err], f)
    expect(run(f, 'report', '--ai', 'cursor', '--no-fail').code).toBe(0)
    expect(run(f, 'report', '--ai', 'cursor', 'extra').code).toBe(1)
    expect(run(f, 'help', 'report').out).toContain('--no-fail')
  })
})
