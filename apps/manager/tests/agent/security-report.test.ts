// The security report in the agent (spec core/security-report.md R9): viewing needs no key, saving needs the window key
// and the folder, and writes a new Markdown file without replacing one. On the fake home of the core tests, with a fake
// managed policy; the folder dialog is replaced. The real ~/.claude, ~/.claude.json, ~/.cursor and ~/.codex are not touched.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { FAKE_KEYS, createReportHome, expectNothingPrivate, reportCatalog } from '../../../../packages/core/test/report-home'
import { snapshot } from '../../../../packages/core/test/fake-home'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createSecurityReports } from '../../src/agent/security-report'
import { tempFolder } from '../temp-folder'

function agent(lang: 'pt' | 'en' = 'pt', picked: () => string | null = () => null) {
  const f = createReportHome()
  const ctx = createEnv({ home: f.home, os: 'linux', env: {} })
  const reports = createSecurityReports({ ctx, catalog: () => reportCatalog(), version: () => '3.6.0', managedSettings: [f.managed] })
  const asked: string[] = []
  const system = { pickFolder: async (_initial: string, title: string) => (asked.push(title), picked()) }
  const settings = { get: () => ({ lang }) }
  const rpc = createRpc({ c: {}, ctx, settings, registry: {}, selfUpdate: {}, account: {}, system, autoLang: () => 'pt', reports } as never)
  const call = (method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<unknown>
  return { f, call, asked }
}

describe('security report calls', () => {
  test('viewing needs no key, reads only and carries hooks, signals and no private value', async () => {
    const { f, call } = agent()
    const before = snapshot(f.raiz)
    const r = (await call('securityReport', [], false)) as Record<string, unknown[]>
    expect(r.atRisk!.length).toBeGreaterThan(0)
    expect(r.hooks!.length).toBeGreaterThan(0)
    expect(r.signals).toContainEqual(expect.objectContaining({ kind: 'secret', item: 'hook PreToolUse' }))
    expect(r.bypass).toEqual([{ source: 'user', file: '~/.claude/settings.json' }])
    expectNothingPrivate([JSON.stringify(r)], f)
    expect(snapshot(f.raiz)).toEqual(before)
  })

  test('saving without the window key: refused, no folder dialog, no file', async () => {
    const folder = tempFolder('sa-relatorio-janela-')
    const { call, asked } = agent('pt', () => folder)
    await expect(call('saveSecurityReport', [], false)).rejects.toThrow('confirm')
    expect(asked).toEqual([])
    expect(readdirSync(folder)).toEqual([])
  })

  test('saving with the key: asks for the folder, writes Markdown in the window language under a new name each time', async () => {
    const folder = tempFolder('sa-relatorio-janela-')
    const { f, call, asked } = agent('pt', () => folder)
    const first = (await call('saveSecurityReport')) as { ok: boolean; path: string }
    expect(asked).toEqual(['Escolha a pasta onde salvar o relatório de segurança'])
    expect(first.ok).toBe(true)
    const files = readdirSync(folder)
    expect(files).toHaveLength(1)
    expect(files[0]).toMatch(/^specialist-agent-security-report-\d{4}-\d{2}-\d{2}\.md$/)
    const md = readFileSync(join(folder, files[0]!), 'utf8')
    expect(md).toMatch(/^# Relatório de segurança do Specialist Agent/)
    expect(md).toContain('Ganchos do Claude Code')
    expect(md).not.toContain(FAKE_KEYS.github)
    expectNothingPrivate([md], f)
    const second = (await call('saveSecurityReport')) as { ok: boolean; path: string }
    expect(second.path).not.toBe(first.path)
    expect(readdirSync(folder)).toHaveLength(2)
    expect(readFileSync(join(folder, files[0]!), 'utf8')).toBe(md)
  })

  test('in English when the window is in English; closing the dialog writes nothing', async () => {
    const folder = tempFolder('sa-relatorio-janela-')
    const en = agent('en', () => folder)
    await en.call('saveSecurityReport')
    expect(readFileSync(join(folder, readdirSync(folder)[0]!), 'utf8')).toMatch(/^# Specialist Agent security report/)
    const closed = agent('pt', () => null)
    const before = snapshot(closed.f.raiz)
    expect(await closed.call('saveSecurityReport')).toEqual({ ok: false })
    expect(snapshot(closed.f.raiz)).toEqual(before)
  })

  test('an unreadable settings file: its reason in the window language, with no piece of the file (R5)', async () => {
    const en = agent('en')
    writeFileSync(join(en.f.home, '.claude', 'settings.json'), `{ "env": { "API_KEY": ${FAKE_KEYS.anthropic} } }`)
    const r = (await en.call('securityReport', [], false)) as { unreadable: { file: string; error: string }[] }
    expect(r.unreadable).toEqual([{ file: '~/.claude/settings.json', error: 'Could not read ~/.claude/settings.json (invalid JSON). I changed nothing in it.' }])
    expectNothingPrivate([JSON.stringify(r)], en.f)
    const pt = (await agent('pt').call('securityReport', [], false)) as { unreadable: unknown[] }
    expect(pt.unreadable).toEqual([])
  })

  test('a file saved under the home folder comes back with ~', async () => {
    let home = ''
    const a = agent('pt', () => home)
    home = a.f.home
    const r = (await a.call('saveSecurityReport')) as { ok: boolean; path: string }
    expect(r.path).toMatch(/^~\/specialist-agent-security-report-\d{4}-\d{2}-\d{2}\.md$/)
  })
})
