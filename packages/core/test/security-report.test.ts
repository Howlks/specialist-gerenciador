// The security report (spec core/security-report.md) over the specialist-context library, with the manager's router and
// connector left out. Everything in a fake home folder with a fake managed policy: the real ~/.claude, ~/.claude.json,
// ~/.cursor and ~/.codex are not touched (report-home.ts).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { reportExitCode } from 'specialist-context'
import { MANAGER_ROUTER_NAME, MANAGER_SERVER_NAME, useManagerLanguage } from '../src/node/context-controller.ts'
import { inLanguage, reportCatalogDate, reportFileName, reportMarkdown, saveReportIn, writeReportFile } from '../src/node/security-report.ts'
import { snapshot } from './fake-home.ts'
import { allOutputs, createReportHome, expectNothingPrivate, reportController } from './report-home.ts'
import { tempFolder } from './temp-folder.ts'

useManagerLanguage()

describe('security report over the fake home (security-report.md)', () => {
  const f = createReportHome()
  const before = snapshot(f.raiz)
  const ctl = reportController(f)
  const r = ctl.securityReport({ projects: [f.projeto], version: '3.6.0', catalogDate: '2026-12-04' })

  it('the three lists: from the catalog with seal, date and findings; at risk; outside with no seal (R2)', () => {
    const frontend = r.fromCatalog.find((i) => i.name === 'frontend-ui')
    expect(frontend).toMatchObject({ ai: 'claude', kind: 'skill', catalogId: 'frontend-ui', seal: 'ok', checkedAt: '2026-12-01', findings: { info: 1 } })
    // Cursor also reads ~/.claude/skills: the same skill comes once per AI that sees it.
    expect(r.atRisk.map((i) => `${i.ai}:${i.name}`)).toEqual(['claude:sql-helper', 'cursor:sql-helper'])
    expect(r.atRisk[0]!.findings).toEqual({ risco: 1, atencao: 1 })
    expect(r.outside.find((i) => i.name === 'remotion-video')).toMatchObject({ seal: 'none', findings: {} })
    // The three AIs are read (R1).
    expect(new Set(r.outside.map((i) => i.ai))).toEqual(new Set(['claude', 'cursor', 'codex']))
    expect([...r.fromCatalog, ...r.outside].some((i) => i.kind === 'instructions')).toBe(false)
  })

  it('the manager router and connector are left out of the lists and the signals (R1)', () => {
    const names = [...r.fromCatalog, ...r.outside].map((i) => i.name)
    expect(names).not.toContain(MANAGER_ROUTER_NAME)
    expect(names).not.toContain(MANAGER_SERVER_NAME)
    expect(r.signals.map((s) => s.item)).not.toContain(MANAGER_SERVER_NAME)
  })

  it('each configuration signal, with the file and the item, never the value (R3, R4)', () => {
    const sig = (kind: string, item: string) => r.signals.find((s) => s.kind === kind && s.item === item)
    expect(sig('secret', 'leaky')).toMatchObject({ ai: 'claude', file: '~/.claude.json', field: 'env.API_KEY' })
    expect(sig('secret', 'keyed')).toMatchObject({ ai: 'cursor', file: '~/.cursor/mcp.json', field: 'args' })
    expect(sig('http', 'plainweb')).toMatchObject({ file: '~/.claude.json' })
    expect(sig('unpinned', 'playwright')).toMatchObject({ field: '@playwright/mcp@latest' })
    expect(sig('unpinned', 'postgres')).toMatchObject({ field: 'postgres-mcp' })
    expect(sig('secret', 'hook PreToolUse')).toMatchObject({ file: '~/.claude/settings.json', field: 'command' })
    expect(sig('bypass', 'permissions.defaultMode')).toMatchObject({ file: '~/.claude/settings.json' })
    // A variable reference is not a secret (R4).
    expect(r.signals.some((s) => s.item === 'referenced')).toBe(false)
    expect(reportExitCode(r)).toBe(2)
  })

  it('hooks and permission rules: event, source, target and file, secrets masked, broad rules flagged (R2, R3)', () => {
    const hook = (event: string) => r.hooks.find((h) => h.event === event)
    expect(hook('PreToolUse')).toMatchObject({ source: 'user', matcher: 'Bash', target: 'curl', file: '~/.claude/settings.json', enabled: true })
    expect(hook('PostToolUse')).toMatchObject({ source: 'project', target: 'node', file: '<projeto>/.claude/settings.json' })
    expect(hook('Stop')).toMatchObject({ source: 'managed', target: 'audit-log' })
    const rule = (rule: string) => r.permissions.find((p) => p.rule === rule)
    expect(rule('Bash')).toMatchObject({ list: 'allow', source: 'user', broad: true })
    expect(rule('Bash(*)')).toMatchObject({ list: 'allow', source: 'local', broad: true, file: '<projeto>/.claude/settings.local.json' })
    expect(rule('Read(./src/**)')).toMatchObject({ broad: false })
    expect(rule('WebFetch')).toMatchObject({ list: 'deny', broad: false })
    expect(rule('WebFetch(domain:example.test)')).toMatchObject({ list: 'ask', source: 'managed' })
    // A project path inside a rule comes out as <projeto>, not spelled out (R5).
    expect(r.permissions.some((p) => p.rule.startsWith('Read(<projeto>'))).toBe(true)
    expect(r.bypass).toEqual([{ source: 'user', file: '~/.claude/settings.json' }])
  })

  it('no secret value, home folder or project name in the text, the Markdown or the JSON, in both languages (R5)', () => {
    expectNothingPrivate(allOutputs(r), f)
  })

  it('header with the date, the version, the catalog date and the two fixed warnings; the sections, in both languages (R7, R11)', () => {
    const pt = reportMarkdown(r, 'pt')
    expect(pt).toMatch(/^# Relatório de segurança do Specialist Agent/)
    expect(pt).toContain('Versão: 3.6.0')
    expect(pt).toContain('Catálogo: 2026-12-04')
    expect(pt).toContain('não quer dizer “seguro”')
    expect(pt).toContain('Um item fora do catálogo não foi lido')
    expect(pt).toContain('não lido')
    for (const title of ['Do catálogo', 'Em risco', 'Fora do catálogo', 'Sinais na configuração', 'Ganchos do Claude Code', 'Regras de permissão do Claude Code', 'bypassPermissions como modo padrão', 'Regras de permissão amplas']) expect(pt).toContain(title)
    const en = reportMarkdown(r, 'en')
    expect(en).toContain('"Analyzed" does not mean "safe"')
    expect(en).toContain('Claude Code hooks')
    // "seguro" and "safe" only in the fixed warning (R11).
    for (const [text, word] of [[pt, /segur[oa]\b/gi], [en, /\b(safe|secure)\b/gi]] as const) expect(text.match(word)?.length).toBe(1)
  })

  it('reads only: the fake home is the same afterwards, and SPECIALIST_LANG is back (R1)', () => {
    expect(snapshot(f.raiz)).toEqual(before)
    expect(process.env.SPECIALIST_LANG).toBe('pt')
  })

  it('--ai: only one AI', () => {
    const only = ctl.securityReport({ ais: ['cursor'], version: '3.6.0' })
    expect(new Set([...only.fromCatalog, ...only.outside].map((i) => i.ai))).toEqual(new Set(['cursor']))
    expect(only.hooks).toEqual([])
  })

  it('without a catalog, everything is outside and the header says so', () => {
    const none = reportController(f, null).securityReport({ version: '3.6.0', catalogDate: reportCatalogDate(null) })
    expect(none.fromCatalog).toEqual([])
    expect(reportMarkdown(none, 'pt')).toContain('Catálogo: não carregado')
  })
})

describe('report helpers (security-report.md R6, R9)', () => {
  it('the catalog date is the day of atualizadoEm', () => {
    expect(reportCatalogDate({ atualizadoEm: '2026-12-04T10:00:00Z' })).toBe('2026-12-04')
    expect(reportCatalogDate({ atualizadoEm: 'ontem' })).toBeNull()
    expect(reportCatalogDate(undefined)).toBeNull()
  })

  it('inLanguage puts SPECIALIST_LANG back, also when it was not set', () => {
    const env: Record<string, string | undefined> = {}
    expect(inLanguage('en', () => env.SPECIALIST_LANG, env)).toBe('en')
    expect('SPECIALIST_LANG' in env).toBe(false)
    env.SPECIALIST_LANG = 'pt'
    expect(() => inLanguage('en', () => { throw new Error('x') }, env)).toThrow('x')
    expect(env.SPECIALIST_LANG).toBe('pt')
  })

  it('a file is only replaced with overwrite; the window never replaces one', () => {
    const dir = tempFolder('sa-relatorio-')
    const file = join(dir, 'r.md')
    writeFileSync(file, 'antes')
    expect(() => writeReportFile(file, 'depois')).toThrow(/EEXIST/)
    expect(readFileSync(file, 'utf8')).toBe('antes')
    writeReportFile(file, 'depois', { overwrite: true })
    expect(readFileSync(file, 'utf8')).toBe('depois')
    const first = saveReportIn(dir, '2026-12-05', 'um')
    const second = saveReportIn(dir, '2026-12-05', 'dois')
    expect(first).toBe(join(dir, reportFileName('2026-12-05')))
    expect(second).toBe(join(dir, 'specialist-agent-security-report-2026-12-05-2.md'))
    expect([readFileSync(first, 'utf8'), readFileSync(second, 'utf8')]).toEqual(['um', 'dois'])
    expect(existsSync(join(dir, 'specialist-agent-security-report-2026-12-05-3.md'))).toBe(false)
  })
})
