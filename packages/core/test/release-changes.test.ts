// What a released commit changed and what the new version starts to ask for (manager/rollback-skip-whats-new.md R26, R27).
import { describe, expect, it } from 'vitest'
import { INSTRUCTION_FILE, readReleaseChanges, startsToAsk, toolAccess } from '../src/release-changes.ts'

const FROM = 'a'.repeat(40)
const changes = (c: Record<string, unknown> = {}) => ({ changes: { from: FROM, at: '2026-12-03', findings: [], ...c } })
const asks = (c: Record<string, unknown>) => startsToAsk(readReleaseChanges(changes(c)))
const values = (c: Record<string, unknown>) => {
  const a = asks(c)
  return { internet: a.internet.map((r) => r.value), terminal: a.terminal.map((r) => r.value), outside: a.outside.map((r) => r.value) }
}

describe('reading security.changes (R26)', () => {
  it('keeps the fields of the summary and fills the missing ones', () => {
    const full = readReleaseChanges(changes({ rulesChanged: true, instructions: { files: ['SKILL.md'], lines: 12 }, added: 2, removed: 1, scripts: [{ file: 'package.json', name: 'postinstall' }], access: { tools: ['WebFetch'], hooks: ['PreToolUse'] } }))
    expect(full).toEqual({ from: FROM, at: '2026-12-03', findings: [], rulesChanged: true, instructions: { files: ['SKILL.md'], lines: 12 }, added: 2, removed: 1, scripts: [{ file: 'package.json', name: 'postinstall' }], access: { tools: ['WebFetch'], hooks: ['PreToolUse'] } })
    // Without the fetched part (R27 of catalog-security): only from, at and findings.
    expect(readReleaseChanges(changes({ findings: ['hooks'] }))).toEqual({ from: FROM, at: '2026-12-03', findings: ['hooks'], rulesChanged: false, instructions: null, added: null, removed: null, scripts: [], access: { tools: [], hooks: [] } })
  })

  it('a malformed summary is read as nothing, and wrong fields are dropped', () => {
    expect(readReleaseChanges(null)).toBeNull()
    expect(readReleaseChanges({})).toBeNull()
    expect(readReleaseChanges({ changes: { from: 'abc', at: '2026-12-03' } })).toBeNull()
    expect(readReleaseChanges({ changes: { from: FROM, at: 'ontem' } })).toBeNull()
    expect(readReleaseChanges({ changes: { from: FROM.toUpperCase(), at: '2026-12-03' } })).toBeNull()
    const odd = readReleaseChanges(changes({ findings: 'hooks', added: -1, removed: 1.5, scripts: [{ file: 1 }, 'x'], access: { tools: [7, 'Bash', 'x'.repeat(500)], hooks: null } }))!
    expect(odd.findings).toEqual([])
    expect([odd.added, odd.removed]).toEqual([null, null])
    expect(odd.scripts).toEqual([])
    expect(odd.access).toEqual({ tools: ['Bash'], hooks: [] })
  })
})

describe('what the new version starts to ask for (R27)', () => {
  it('internet: WebFetch, WebSearch and the internet findings', () => {
    expect(values({ access: { tools: ['WebFetch(domain:example.com)', 'WebSearch'], hooks: [] } }).internet).toEqual(['WebFetch(domain:example.com)', 'WebSearch'])
    for (const id of ['script-internet', 'envia-dados', 'baixa-e-executa']) expect(values({ findings: [id] }).internet, id).toEqual([id])
    expect(asks({ findings: ['envia-dados'] }).internet[0]).toEqual({ kind: 'finding', value: 'envia-dados' })
  })

  it('terminal: Bash and PowerShell rules, hook events, the hooks and sudo findings and package.json scripts', () => {
    expect(values({ access: { tools: ['Bash(git add *)', 'Bash', 'PowerShell(Get-ChildItem *)'], hooks: [] } }).terminal).toEqual(['Bash(git add *)', 'Bash', 'PowerShell(Get-ChildItem *)'])
    expect(asks({ access: { tools: [], hooks: ['SessionStart'] } }).terminal).toEqual([{ kind: 'hook', value: 'SessionStart' }])
    for (const id of ['hooks', 'sudo']) expect(values({ findings: [id] }).terminal, id).toEqual([id])
    expect(asks({ scripts: [{ file: 'package.json', name: 'postinstall' }] }).terminal).toEqual([{ kind: 'script', value: 'package.json: postinstall' }])
  })

  it('files outside the project: Read, Edit or Write with an absolute, home or parent (..) path, and the credenciais finding', () => {
    const tools = ['Read(~/.ssh/id_rsa)', 'Edit(//etc/hosts)', 'Write(/tmp/x)', 'Read(C:\\Users\\ana\\x)', 'Read($HOME/.aws/*)', 'Edit(%USERPROFILE%\\x)', 'Read(\\\\server\\x)', 'Read(../segredos/**)', 'Edit(./../x)', 'Write(..\\x)', 'Read(..)']
    expect(values({ access: { tools, hooks: [] } }).outside).toEqual(tools)
    expect(values({ findings: ['credenciais'] }).outside).toEqual(['credenciais'])
  })

  it('no line when nothing new is asked for: empty summary, project paths, other tools and other findings', () => {
    const none = { internet: [], terminal: [], outside: [] }
    expect(startsToAsk(null)).toEqual(none)
    expect(asks({})).toEqual(none)
    expect(asks({ instructions: { files: ['SKILL.md'], lines: 40 }, added: 3, removed: 2, findings: ['telemetria', 'injecao'], access: { tools: ['Read(./docs/**)', 'Edit(src/**)', 'Read(..docs/x)', 'Read(.hidden/x)', 'Read', 'Glob', 'mcp__x__y'], hooks: [] } })).toEqual(none)
  })

  it('a tool entry by itself', () => {
    expect(toolAccess('  WebFetch  ')).toBe('internet')
    expect(toolAccess('Bash(npm run test:*)')).toBe('terminal')
    expect(toolAccess('Write(~/notes.md)')).toBe('outside')
    expect(toolAccess('Write(notes.md)')).toBeNull()
    expect(toolAccess('Task')).toBeNull()
  })
})

describe('instruction files (operations/catalog-security.md R7)', () => {
  it('the same files the scan reads as instructions', () => {
    for (const f of ['SKILL.md', 'skills/x/SKILL.md', 'CLAUDE.md', 'AGENTS.md', 'agents/reviewer.md', 'commands/do.md', '.claude/commands/x.md', 'plugins/p/skills/y/notes.md']) expect(INSTRUCTION_FILE.test(f), f).toBe(true)
    for (const f of ['README.md', 'docs/SKILL.txt', 'agents/x.txt', 'src/agents.ts', 'skills.md']) expect(INSTRUCTION_FILE.test(f), f).toBe(false)
  })
})
