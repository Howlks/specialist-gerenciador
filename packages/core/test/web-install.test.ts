// Install from the site without the manager (site/install-with-ai.md): the AI values, the list order and the R4 table rows
// of slice 1, and the module stays pure (no node: imports).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { WEB_AIS, aiChoices, effectiveAI, readAI, webPath, webPlan, type WebInstallItem } from '../src/web-install.ts'

const item = (over: Partial<WebInstallItem>): WebInstallItem => ({ id: 'x', kind: 'plugin', env: ['ccpc'], i: { t: 'cmd', c: ['claude plugin install x@y'] }, ...over })

describe('the ia value (R1, R3)', () => {
  it('only the five AIs are read; anything else becomes empty', () => {
    expect(WEB_AIS).toEqual(['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'])
    for (const a of WEB_AIS) expect(readAI(a)).toBe(a)
    for (const x of ['', 'codex', 'Claude', ' claude', null, undefined, 1, {}, ['claude']]) expect(readAI(x)).toBe('')
  })

  it('gerenciador is offered only with a published agent, and then first', () => {
    expect(aiChoices(true)).toEqual(['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'])
    expect(aiChoices(false)).toEqual(['claude', 'claude-web', 'cursor', 'vscode'])
    expect(effectiveAI('gerenciador', false)).toBe('')
    expect(effectiveAI('gerenciador', true)).toBe('gerenciador')
    expect(effectiveAI('claude', false)).toBe('claude')
    expect(effectiveAI('', true)).toBe('')
  })
})

describe('one path per AI (R4)', () => {
  it('gerenciador: the manager button for any item', () => {
    expect(webPath('gerenciador', item({ kind: 'app', env: ['app'], i: { t: 'pip' } }))).toEqual({ kind: 'manager' })
  })

  it('claude: plugin, mod, skill or mcp in ccpc with cmd gives the i.c commands, in order', () => {
    const c = ['claude plugin marketplace add a/b', 'claude plugin install p@b']
    for (const kind of ['plugin', 'mod', 'skill', 'mcp']) expect(webPath('claude', item({ kind, i: { t: 'cmd', c } }))).toEqual({ kind: 'commands', commands: c })
  })

  it('claude: no ccpc, another install type, another kind or no command falls to no path', () => {
    expect(webPath('claude', item({ env: ['chat', 'ccweb'] })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'skilldir' } })).kind).toBe('none')
    for (const kind of ['app', 'lib', 'cli']) expect(webPath('claude', item({ kind })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'cmd', c: [] } })).kind).toBe('none')
    expect(webPath('claude', item({ i: { t: 'cmd' } })).kind).toBe('none')
  })

  it('claude-web: chat builtin is already in Claude; the rest has no path', () => {
    expect(webPath('claude-web', item({ chat: 'builtin' }))).toEqual({ kind: 'builtin' })
    expect(webPath('claude-web', item({})).kind).toBe('none')
    // builtin only counts in the chat: Claude Code still gets the commands.
    expect(webPath('claude', item({ chat: 'builtin' })).kind).toBe('commands')
  })

  it('cursor and vscode: no path in this slice', () => {
    for (const ai of ['cursor', 'vscode'] as const) {
      expect(webPath(ai, item({ kind: 'mcp' })).kind).toBe('none')
      expect(webPath(ai, item({ chat: 'builtin' })).kind).toBe('none')
    }
  })
})

describe('a pack or My setup (R5)', () => {
  it('item by item, in order, with the items with no path apart', () => {
    const a = item({ id: 'a' })
    const b = item({ id: 'b', kind: 'app', env: ['app'] })
    const c = item({ id: 'c', kind: 'skill', i: { t: 'cmd', c: ['npx skills add c'] } })
    const plan = webPlan('claude', [a, b, c])
    expect(plan.paths.map((p) => p.item.id)).toEqual(['a', 'c'])
    expect(plan.none.map((m) => m.id)).toEqual(['b'])
  })
})

describe('pure code (R2)', () => {
  it('web-install.ts imports nothing from node: or core/node', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'web-install.ts'), 'utf8')
    expect(src).not.toMatch(/from\s+['"]node:/)
    expect(src).not.toMatch(/import\(\s*['"]node:/)
    expect(src).not.toMatch(/from\s+['"][^'"]*\/node\//)
    expect(src).not.toMatch(/\brequire\(/)
  })
})
