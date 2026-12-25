// The instruction files the AIs read (docs/specs/core/rules-and-instructions.md), on a fake home folder.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { estimateTokens } from 'specialist-context'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { InstructionsError, importsIn, planUnify, readInstructions, resolveImports, withoutComments, writeUnify } from '../src/node/instructions.ts'
import { createFakeHome, snapshot, write } from './fake-home.ts'
import { asShown } from './as-shown.ts'

useManagerLanguage()
const MS = 30000

const open = (f: ReturnType<typeof createFakeHome>) => createContextController({ home: f.home, project: f.project, env: f.env, os: 'linux', catalog: null })
const byId = (ctl: ReturnType<typeof open>, ai: 'claude' | 'cursor' | 'codex', id: string) => readInstructions(ctl, [ai]).ais[0]!.files.find((x) => x.id === id)

describe('imports of a CLAUDE.md (R4)', () => {
  it('reads @path outside code, with escaped spaces, and leaves names, quotes, e-mails and backslashes out', () => {
    const text = ['See @docs/guia.md, and (not) a@b.com or @herbert.', 'Spaces: @Design\\ Docs/api.md', '`@code.md` ``x `@y.md` ``', '```', '@inside.md', '```', '@"quoted.md" @docs\\win.md', '<!-- @hidden.md -->', '- @~/.claude/me.md'].join('\n')
    expect(importsIn(text)).toEqual(['docs/guia.md', 'Design Docs/api.md', '~/.claude/me.md'])
  })

  it('strips block comments, but not the ones in a code block', () => {
    expect(withoutComments('a\n<!-- x\ny -->\nb\n```\n<!-- keep -->\n```')).toBe('a\nb\n```\n<!-- keep -->\n```')
  })

  it('follows four hops, stops on a cycle, counts a file once and tells a missing one from a name', () => {
    const f = createFakeHome()
    const p = (n: string) => join(f.project, n)
    write(p('CLAUDE.md'), '@a.md @a.md @falta.md @types/node')
    for (const [from, to] of [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e']]) write(p(`${from}.md`), `${from} @${to}.md @CLAUDE.md`)
    write(p('e.md'), 'too far')
    const found = resolveImports(p('CLAUDE.md'), readFileSync(p('CLAUDE.md'), 'utf8'), f.home)
    expect(found.map((x) => [x.path, x.state])).toEqual([[p('a.md'), 'ok'], [p('b.md'), 'ok'], [p('c.md'), 'ok'], [p('d.md'), 'ok'], [p('falta.md'), 'missing']])
  })
})

describe('what each AI reads (R1 to R8)', { timeout: MS }, () => {
  it('Claude Code: user and project rules, 0 for a rule with paths, imports in the cost, most tokens first', () => {
    const f = createFakeHome()
    write(join(f.home, '.claude', 'rules', 'estilo.md'), 'Frases curtas.\n')
    write(join(f.home, '.claude', 'rules', 'web', 'react.md'), '---\npaths: "**/*.tsx"\n---\n\nUse hooks.\n')
    write(join(f.project, '.claude', 'rules', 'proj.md'), 'Rode os testes.\n')
    write(join(f.project, 'CLAUDE.md'), '# Projeto\n\n@docs/guia.md\n')
    write(join(f.project, 'docs', 'guia.md'), 'g'.repeat(400))
    const ctl = open(f)
    const before = snapshot(f.root)
    const view = readInstructions(ctl, ['claude']).ais[0]!
    expect(byId(ctl, 'claude', 'claude:rule:estilo')).toMatchObject({ state: 'on', manageable: true, tokens: estimateTokens('Frases curtas.\n'), description: 'Frases curtas.' })
    expect(byId(ctl, 'claude', 'claude:rule:web:react')).toMatchObject({ state: 'onDemand', tokens: 0 })
    expect(byId(ctl, 'claude', 'claude:project:rule:proj')).toMatchObject({ state: 'project', manageable: false })
    const main = byId(ctl, 'claude', 'claude:project:instructions:CLAUDE.md')!
    expect(main.imports).toEqual([{ path: join(f.project, 'docs', 'guia.md'), tokens: 100, state: 'ok' }])
    expect(main.tokens).toBeGreaterThan(100)
    expect(view.files[0]!.id).toBe(main.id)
    expect(view.total).toBe(view.files.reduce((n, x) => n + x.tokens, 0))
    // The same numbers reach `context`.
    expect(ctl.items('claude').find((i) => i.id === main.id)!.tokens).toBe(main.tokens)
    expect(snapshot(f.root)).toEqual(before)
  })

  it('Claude Code reads AGENTS.md only with no CLAUDE.md in the way, and follows the setting', () => {
    const f = createFakeHome()
    const agents = 'claude:project:instructions:AGENTS.md'
    expect(byId(open(f), 'claude', agents)).toMatchObject({ state: 'project' })
    write(join(f.project, 'CLAUDE.local.md'), 'Meu.')
    expect(byId(open(f), 'claude', agents)).toBeUndefined()
    const settings = (instructionFiles: string) => write(join(f.home, '.claude', 'settings.json'), { pluginConfigs: { 'cc-plugin-agents-md@builtin': { options: { instructionFiles } } } })
    settings('claude-md-and-agents-md')
    expect(byId(open(f), 'claude', agents)).toBeDefined()
    settings('managed-only')
    expect(readInstructions(open(f), ['claude']).ais[0]!.files.filter((x) => x.kind === 'instructions')).toEqual([])
  })

  it('a CLAUDE.md above the project counts; the one in ~/.claude counts once', () => {
    const f = createFakeHome()
    write(join(f.root, 'CLAUDE.md'), 'Acima.')
    const below = createContextController({ home: f.home, project: join(f.home, 'dev'), env: f.env, os: 'linux', catalog: null })
    mkdirSync(join(f.home, 'dev'))
    const names = readInstructions(below, ['claude']).ais[0]!.files.map((x) => x.path)
    expect(names.filter((x) => x === join(f.home, '.claude', 'CLAUDE.md'))).toHaveLength(1)
    expect(names).toContain(join(f.root, 'CLAUDE.md'))
  })

  it('an unreadable file shows as unreadable, with 0 tokens, and never goes to the library', () => {
    const f = createFakeHome()
    mkdirSync(join(f.project, 'CLAUDE.local.md'))
    writeFileSync(join(f.project, 'AGENTS.md'), Buffer.from([0xff, 0xfe, 0x41]))
    const file = join(f.home, '.claude', 'rules', 'ruim.md')
    write(file, 'x')
    writeFileSync(file, Buffer.from([0xc3, 0x28]))
    const ctl = open(f)
    expect(byId(ctl, 'claude', 'claude:project:instructions:CLAUDE.local.md')).toMatchObject({ state: 'unreadable', tokens: 0, reason: expect.stringContaining('EISDIR') })
    for (const ai of ['cursor', 'codex'] as const) expect(byId(ctl, ai, `${ai}:project:instructions:AGENTS.md`)).toMatchObject({ state: 'unreadable', reason: expect.stringContaining('UTF-8') })
    expect(byId(ctl, 'claude', 'claude:rule:ruim')).toMatchObject({ state: 'unreadable', manageable: false })
    expect(() => ctl.store(['claude:rule:ruim'], { ai: 'claude' })).toThrow()
  })

  it('.cursorrules, the Codex limit and the files of other tools', () => {
    const f = createFakeHome()
    write(join(f.project, '.cursorrules'), 'c'.repeat(40))
    write(join(f.home, '.codex', 'AGENTS.md'), 'á'.repeat(20000))
    write(join(f.project, 'GEMINI.md'), 'g'.repeat(80))
    const ctl = open(f)
    expect(byId(ctl, 'cursor', 'cursor:project:instructions:.cursorrules')).toMatchObject({ tokens: 10, manageable: false })
    expect(byId(ctl, 'codex', 'codex:instructions:AGENTS.md')).toMatchObject({ truncated: true, tokens: 4096 })
    expect(readInstructions(ctl).others).toEqual([{ path: join(f.project, 'GEMINI.md'), tokens: 20 }])
  })
})

describe('the five newer AIs (R1, R2, R6, R8, R10)', { timeout: MS }, () => {
  it('each reads its own files, a file one of them reads leaves the list of the others, and Antigravity cuts at 24,000 bytes', () => {
    const f = createFakeHome()
    for (const d of ['.gemini/config', '.copilot', '.config/devin', '.config/opencode']) mkdirSync(join(f.home, ...d.split('/')), { recursive: true })
    write(join(f.home, '.gemini', 'settings.json'), {})
    write(join(f.home, '.gemini', 'GEMINI.md'), 'g'.repeat(30000))
    for (const n of ['AGENTS.md', 'GEMINI.md', '.windsurfrules', '.clinerules']) write(join(f.project, n), 'x'.repeat(40))
    write(join(f.project, '.github', 'copilot-instructions.md'), 'x'.repeat(40))
    const view = readInstructions(open(f))
    const project = (ai: string) => view.ais.find((a) => a.ai === ai)!.files.filter((x) => x.scope === 'project' && x.kind === 'instructions').map((x) => x.name).sort()
    expect(project('antigravity')).toEqual(['AGENTS.md', 'GEMINI.md'])
    expect(project('vscode')).toEqual(['.github/copilot-instructions.md', 'AGENTS.md'])
    expect(project('gemini-cli')).toEqual(['GEMINI.md'])
    expect(project('windsurf')).toEqual(['.windsurfrules', 'AGENTS.md'])
    expect(project('opencode')).toEqual(['AGENTS.md'])
    expect(view.others.map((o) => o.path)).toEqual([join(f.project, '.clinerules')])
    const user = (ai: string) => view.ais.find((a) => a.ai === ai)!.files.find((x) => x.path === join(f.home, '.gemini', 'GEMINI.md'))!
    expect(user('antigravity')).toMatchObject({ truncated: true, tokens: 6000 })
    expect(user('gemini-cli').truncated).toBeUndefined()
  })

  it('a file that is not UTF-8, or a folder in its place, shows as unreadable in the AI that reads it', () => {
    const f = createFakeHome()
    write(join(f.home, '.gemini', 'settings.json'), {})
    mkdirSync(join(f.home, '.copilot'), { recursive: true })
    writeFileSync(join(f.project, 'GEMINI.md'), Buffer.from([0x61, 0xff, 0xfe]))
    mkdirSync(join(f.project, '.github', 'copilot-instructions.md'), { recursive: true })
    const view = readInstructions(open(f), ['gemini-cli', 'vscode'])
    for (const [ai, name] of [['gemini-cli', 'GEMINI.md'], ['vscode', 'copilot-instructions.md']]) {
      expect(view.ais.find((a) => a.ai === ai)!.files.filter((x) => x.name === name), ai).toMatchObject([{ state: 'unreadable', tokens: 0, manageable: false }])
    }
    expect(view.others).toEqual([])
  })

  it('a user rule of Antigravity and of Windsurf goes to the library and comes back byte for byte', () => {
    const f = createFakeHome()
    mkdirSync(join(f.home, '.config', 'devin'), { recursive: true })
    const files = { antigravity: join(f.home, '.gemini', 'config', 'rules', 'tables.md'), windsurf: join(f.home, '.devin', 'rules', 'tables.md') } as const
    for (const file of Object.values(files)) write(file, '---\ntrigger: always_on\n---\nAlign numbers right.\n')
    const ctl = open(f)
    for (const [ai, file] of Object.entries(files) as ['antigravity' | 'windsurf', string][]) {
      const before = readFileSync(file, 'utf8')
      expect(ctl.store([`${ai}:rule:tables`], { ai, noRouter: true })[0]!.errors).toEqual([])
      expect(readInstructions(ctl, [ai]).ais[0]!.files.find((x) => x.kind === 'rule')).toMatchObject({ state: 'library', tokens: 0 })
      asShown(ctl).unstore([`${ai}:rule:tables`], { ai })
      expect(readFileSync(file, 'utf8')).toBe(before)
    }
  })
})

describe('a user rule in the library (R9 to R11)', { timeout: MS }, () => {
  it('goes and comes back byte for byte, asks for a new session, and is found and loaded meanwhile', () => {
    const f = createFakeHome()
    write(join(f.home, '.claude', 'rules', 'web', 'tabelas.md'), '---\ndescription: Spreadsheet formatting rules\n---\n\nAlign numbers right.\n')
    // Without the router, which stays once it is created.
    write(join(f.home, '.specialist-agent', 'profiles.json'), { version: 1, router: false })
    const ctl = open(f)
    const ignore = (r: string) => r.includes('.specialist-agent') || r.endsWith('.sa-bak')
    const before = snapshot(f.root, ignore)
    const [r] = ctl.store(['claude:rule:web:tabelas'], { ai: 'claude' })
    expect(r!.errors).toEqual([])
    expect(r!.restartNeeded).toBe(true)
    expect(byId(ctl, 'claude', 'claude:rule:web:tabelas')).toMatchObject({ state: 'library', tokens: 0 })
    expect(ctl.find('spreadsheet formatting', { ai: 'claude' }).items[0]).toMatchObject({ id: 'claude:rule:web:tabelas', kind: 'rule' })
    expect(ctl.load('claude:rule:web:tabelas', { ai: 'claude' })).toMatchObject({ instructions: 'Align numbers right.' })
    expect(asShown(ctl).unstore(['claude:rule:web:tabelas'], { ai: 'claude' })[0]!.restartNeeded).toBe(true)
    expect(snapshot(f.root, ignore)).toEqual(before)
  })

  it('a project rule and the instructions never go; a profile leaves a rule that costs nothing', () => {
    const f = createFakeHome()
    write(join(f.home, '.claude', 'rules', 'livre.md'), '---\npaths: "*.sql"\n---\nx\n')
    write(join(f.home, '.claude', 'rules', 'paga.md'), 'Sempre em português.\n')
    write(join(f.project, '.claude', 'rules', 'proj.md'), 'Do projeto.\n')
    const ctl = open(f)
    for (const id of ['claude:project:rule:proj', 'claude:instructions:CLAUDE.md']) expect(() => ctl.store([id], { ai: 'claude' })).toThrow()
    const stored = ctl.applyProfile('video', 'claude', { simulate: true }).store.map((i) => i.id)
    expect(stored).toContain('claude:rule:paga')
    expect(stored).not.toContain('claude:rule:livre')
  })
})

describe('unify (R12, R13)', () => {
  it('creates CLAUDE.md once, and Claude Code then counts AGENTS.md through it', () => {
    const f = createFakeHome()
    write(join(f.project, 'CLAUDE.local.md'), 'Meu.')
    const plan = planUnify(f.project, f.home)
    expect(plan).toEqual({ status: 'create', file: join(f.project, 'CLAUDE.md'), text: '@AGENTS.md\n' })
    writeUnify(plan)
    expect(readFileSync(plan.file, 'utf8')).toBe('@AGENTS.md\n')
    expect(byId(open(f), 'claude', 'claude:project:instructions:CLAUDE.md')!.imports[0]).toMatchObject({ path: join(f.project, 'AGENTS.md'), state: 'ok' })
    expect(planUnify(f.project, f.home).status).toBe('uses')
    // Something showed up between the plan and the write: it stays.
    write(plan.file, 'meu')
    expect(() => writeUnify(plan)).toThrow(InstructionsError)
    expect(readFileSync(plan.file, 'utf8')).toBe('meu')
    expect(planUnify(f.project, f.home).status).toBe('exists')
  })

  it('without a readable AGENTS.md with text, nothing happens', () => {
    const f = createFakeHome()
    write(join(f.project, 'AGENTS.md'), '  \n')
    expect(() => planUnify(f.project, f.home)).toThrow(expect.objectContaining({ code: 'noAgents' }))
    writeFileSync(join(f.project, 'AGENTS.md'), Buffer.from([0xff]))
    expect(() => planUnify(f.project, f.home)).toThrow(expect.objectContaining({ code: 'unreadable' }))
  })
})