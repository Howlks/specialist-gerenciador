// The overlap between the global folder and the projects (docs/specs/core/cross-project-overlap.md), on fake homes.
import { mkdirSync, symlinkSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { findOverlap, leftover, type OverlapItem } from '../src/overlap.ts'
import { useManagerLanguage } from '../src/node/context-controller.ts'
import { MAX_PROJECTS, MAX_SKILL_FILES, OverlapError, analyzeOverlap, skillContent, usesByKey } from '../src/node/overlap.ts'
import { createFakeHome, skill, snapshot, write } from './fake-home.ts'
import type { Catalog } from '../src/types.ts'
import { removeTree, tempFolder } from './temp-folder.ts'

useManagerLanguage()

const item = (name: string, project: string | null, more: Partial<OverlapItem> = {}): OverlapItem => ({
  id: `claude:skill:${name}`, kind: 'skill', name, description: '', project, path: `${project ?? '~'}/${name}`, enabled: true, cost: 10, manageable: project === null, hash: 'h', files: { 'SKILL.md': 'h' }, mtime: 1, ...more,
})
const NINE = 'alpha bravo carbon delta ember falcon granite harbor'

describe('the pure comparison', () => {
  it('copies: what to keep depends on where they are', () => {
    expect(findOverlap([item('x', '/a'), item('X', null)])[0]).toMatchObject({ type: 'copy', suggestion: 'use-global', store: null, leftover: 10 })
    expect(findOverlap([item('x', '/a'), item('x', '/b')])[0]).toMatchObject({ type: 'copy', suggestion: 'move-to-global', leftover: 0 })
    expect(findOverlap([item('x', null), item('x', null, { path: '~/other/x', id: 'claude:skill:x#2' })])[0]).toMatchObject({ suggestion: 'keep-one', store: 'claude:skill:x#2' })
    // The other one is off already: nothing to store.
    expect(findOverlap([item('x', null), item('x', null, { path: '~/other/x', enabled: false })])[0]).toMatchObject({ suggestion: 'keep-one', store: null, leftover: 0 })
    expect(findOverlap([item('x', null), item('y', '/a')])).toEqual([])
    expect(findOverlap([item('x', null), item('x', '/a', { kind: 'agent' })])).toEqual([])
  })

  it('versions: other content, or content that could not be compared', () => {
    const [g] = findOverlap([item('x', null), item('x', '/a', { hash: 'i', mtime: 5, files: { 'SKILL.md': 'i', 'b.md': 'b' } })])
    expect(g).toMatchObject({ type: 'versions', suggestion: 'pick-version', newest: '/a/x' })
    expect(g!.places.map((p) => p.differs)).toEqual([['SKILL.md', 'b.md'], []])
    expect(findOverlap([item('x', null, { hash: null }), item('x', '/a', { hash: null })])[0]!.type).toBe('versions')
  })

  it('similar: 8 words or more and 60% in common', () => {
    const with_ = (name: string, description: string) => item(name, null, { description, hash: name })
    const uses = (_: unknown, n: string) => (n === 'one' ? 3 : 1)
    const [g] = findOverlap([with_('one', NINE), with_('two', `${NINE} zebra`)], uses)
    expect(g).toMatchObject({ type: 'similar', names: ['one', 'two'], suggestion: 'check-same', mostUsed: 'one', uses30: { one: 3, two: 1 } })
    expect(g!.similarity).toBeCloseTo(8 / 9)
    expect(findOverlap([with_('one', NINE), with_('two', `${NINE} zebra`)], () => 2)[0]!.mostUsed).toBeNull()
    expect(findOverlap([with_('one', NINE), with_('two', 'alpha bravo carbon delta island jungle kitchen lemon')])).toEqual([])
    const seven = NINE.split(' ').slice(1).join(' ')
    expect(findOverlap([with_('one', seven), with_('two', seven)])).toEqual([])
  })

  it('an item the policy requires is never the one to delete or store', () => {
    const must = { required: true }
    expect(findOverlap([item('x', '/a'), item('X', null, must)])[0]).toMatchObject({ suggestion: 'keep-required', required: ['X'], store: null })
    expect(findOverlap([item('x', null, must), item('x', null, { path: '~/other/x', id: 'claude:skill:x#2', ...must })])[0]).toMatchObject({ suggestion: 'keep-required', store: null })
    expect(findOverlap([item('x', null, must), item('x', '/a', { hash: 'i' })])[0]).toMatchObject({ type: 'versions', suggestion: 'keep-required' })
    const [g] = findOverlap([item('one', null, { description: NINE, hash: 'a' }), item('two', null, { description: NINE, hash: 'b', ...must })])
    expect(g).toMatchObject({ type: 'similar', names: ['one', 'two'], suggestion: 'keep-required', required: ['two'] })
  })

  it('leftover: the worst conversation, without what is off', () => {
    expect(leftover([item('x', null), item('x', '/a', { cost: 30 }), item('x', '/b')])).toBe(10)
    expect(leftover([item('x', null, { enabled: false }), item('x', '/a')])).toBe(0)
  })
})

describe('reading the computer', { timeout: 60000 }, () => {
  const now = new Date(2026, 11, 24, 12)
  function computer() {
    const f = createFakeHome()
    const other = join(f.root, 'outro')
    const copy = skill('sql-helper', 'Write SQL queries for Postgres databases and data analysis.')
    write(join(f.project, '.claude', 'skills', 'sql-helper', 'SKILL.md'), copy.replace(/\n/g, '\r\n'))
    write(join(other, '.claude', 'skills', 'sql-helper', 'SKILL.md'), copy)
    write(join(other, '.claude', 'agents', 'game-designer.md'), '---\nname: game-designer\ndescription: Other.\n---\n\nOther.\n')
    utimesSync(join(other, '.claude', 'agents', 'game-designer.md'), new Date(4e12), new Date(4e12))
    write(join(f.home, '.claude.json'), {
      mcpServers: { api: { command: 'npx', args: ['api@latest', '--token=abc'], env: { SECRET: 'nao-mostrar' } }, notas: { url: 'https://n.example/mcp?token=qwerty' } },
      projects: { [f.project]: {}, [other]: { mcpServers: { api: { command: 'npx', args: ['api@1.2.0'] }, anotar: { url: 'https://n.example/mcp?token=qwerty' } } }, [f.home]: {}, [join(f.root, 'sumiu')]: {} },
    })
    const read = (more = {}) => analyzeOverlap({ home: f.home, project: f.project, env: f.env, os: 'linux', ais: ['claude'], now, ...more })
    return { ...f, other, read }
  }

  it('finds copies (CRLF or not), versions and connectors, without a secret, changing nothing', () => {
    const f = computer()
    const before = snapshot(f.root)
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new TypeError('no network') })
    const r = f.read()
    expect(fetch).not.toHaveBeenCalled()
    fetch.mockRestore()
    expect(r.projects).toEqual([f.project, f.other])
    const by = (n: string) => r.ais[0]!.groups.find((g) => g.names.includes(n))
    expect(by('sql-helper')).toMatchObject({ type: 'copy', suggestion: 'use-global', uses30: null })
    expect(by('sql-helper')!.places.map((p) => p.project)).toEqual([null, f.other, f.project].sort((a, b) => (a === null ? -1 : b === null ? 1 : a.localeCompare(b))))
    expect(by('game-designer')).toMatchObject({ type: 'versions', newest: join(f.other, '.claude', 'agents', 'game-designer.md') })
    expect(by('api')).toMatchObject({ type: 'versions', kind: 'mcp', newest: null })
    expect(by('notas')).toMatchObject({ type: 'similar', names: ['anotar', 'notas'], similarity: 1 })
    for (const secret of ['nao-mostrar', 'token=abc', 'qwerty']) expect(JSON.stringify(r)).not.toContain(secret)
    expect(snapshot(f.root)).toEqual(before)
  })

  it('follows what the machine and each project require, and reads on with a policy that is not valid', () => {
    const f = computer()
    const catalog = vi.fn(() => ({ items: [{ id: 'sql-helper', repo: 'ana/sql', kind: 'skill', i: { t: 'skilldir', dir: 'sql-helper' } }], packs: [] }) as unknown as Catalog)
    const group = (r = f.read({ catalog })) => r.ais[0]!.groups.find((g) => g.names[0] === 'sql-helper')!
    expect(group()).toMatchObject({ suggestion: 'use-global', required: [] })
    expect(catalog).not.toHaveBeenCalled()

    // Another project's file: the global copy serves it too.
    const file = join(f.other, 'specialist-policy.json')
    write(file, { version: 1, required: ['sql-helper'] })
    expect(group()).toMatchObject({ suggestion: 'keep-required', required: ['sql-helper'], store: null })
    // Required and refused at once: it may leave.
    write(file, { version: 1, required: ['sql-helper'], forbidden: { owners: ['ana'] } })
    expect(group().suggestion).toBe('use-global')
    removeTree(file)
    write(join(f.home, '.specialist-agent', 'policy.json'), { version: 1, required: ['sql-helper'] })
    expect(group().suggestion).toBe('keep-required')

    write(file, '{ broken')
    const before = snapshot(f.root)
    const r = f.read({ catalog })
    expect(r.invalidPolicies).toEqual([file])
    expect(r.ais[0]!.groups.every((g) => g.store === null)).toBe(true)
    expect(snapshot(f.root)).toEqual(before)
  })

  it('uses of the last 30 days, only for Claude Code', () => {
    const f = computer()
    write(join(f.home, '.specialist-agent', 'usage.json'), { version: 2, files: { a: { days: { '2026-12-24': { 'skill:sql-helper': 2 }, '2026-11-25': { 'cmd:sql-helper': 1 }, '2026-11-24': { 'skill:sql-helper': 50 } } } } })
    const g = f.read().ais[0]!.groups.find((x) => x.names[0] === 'sql-helper')!
    expect(g.uses30).toEqual({ 'sql-helper': 3 })
    write(join(f.home, '.specialist-agent', 'usage.json'), { version: 1, files: {} })
    expect(usesByKey(join(f.home, '.specialist-agent', 'usage.json'), now)).toBeNull()
  })

  it('the newer AIs: a copy of their own skill in a project, and the same connector under two names', () => {
    const f = createFakeHome()
    const text = skill('maps', 'Draws maps.')
    write(join(f.home, '.config', 'opencode', 'skills', 'maps', 'SKILL.md'), text)
    write(join(f.project, '.opencode', 'skills', 'maps', 'SKILL.md'), text)
    write(join(f.home, '.config', 'opencode', 'opencode.json'), { mcp: { notes: { type: 'remote', url: 'https://notes.example/mcp' } } })
    write(join(f.project, 'opencode.json'), { mcp: { wiki: { type: 'remote', url: 'https://notes.example/mcp' } } })
    write(join(f.home, '.gemini', 'settings.json'), { mcpServers: { notes: { httpUrl: 'https://notes.example/mcp' } } })
    write(join(f.project, '.gemini', 'settings.json'), { mcpServers: { notes: { httpUrl: 'https://notes.example/mcp' } } })
    const report = analyzeOverlap({ home: f.home, project: f.project, env: f.env, os: 'linux', ais: ['opencode', 'gemini-cli'] })
    const groups = (ai: string) => report.ais.find((a) => a.ai === ai)!.groups.map((g) => [g.type, g.names.join(' '), g.places.length]).sort()
    expect(groups('opencode')).toEqual([['copy', 'maps', 2], ['similar', 'notes wiki', 2]])
    expect(groups('gemini-cli')).toEqual([['copy', 'notes', 2]])
  })

  it('each AI on its own, what is in the library stays out, and --folder replaces the list', () => {
    const f = computer()
    write(join(f.home, '.cursor', 'skills', 'sql-helper', 'SKILL.md'), skill('sql-helper', 'Write SQL queries for Postgres databases and data analysis.'))
    const r = f.read({ ais: ['claude', 'cursor'], folder: f.other })
    expect(r.projects).toEqual([f.other, join(f.other, '.claude')].filter((p) => !p.endsWith('.claude')))
    const claude = r.ais[0]!.groups.find((g) => g.names[0] === 'sql-helper')!
    expect(claude.places.every((p) => !p.path.includes('.cursor'))).toBe(true)
    expect(r.ais[1]!.groups.every((g) => g.uses30 === null)).toBe(true)
    expect(f.read({ folder: f.root }).projects).toContain(f.project)
    expect(() => f.read({ folder: join(f.root, 'nada') })).toThrow(OverlapError)
  })

  it('a link to the same folder counts once, and there is a limit of projects', () => {
    const f = computer()
    const linked = join(f.root, 'linked')
    mkdirSync(join(linked, '.claude'), { recursive: true })
    symlinkSync(join(f.home, '.claude', 'skills'), join(linked, '.claude', 'skills'), 'junction')
    write(join(f.home, '.claude.json'), { projects: { [linked]: {} } })
    expect(f.read({ project: null }).ais[0]!.groups).toEqual([])
    const many = tempFolder('sa-many-')
    for (let i = 0; i < MAX_PROJECTS; i++) mkdirSync(join(many, `p${i}`))
    expect(f.read({ folder: many })).toMatchObject({ overLimit: 1, projects: { length: MAX_PROJECTS } })
  })

  it('a skill with too many files is not compared', () => {
    const dir = tempFolder('sa-skill-')
    for (let i = 0; i < MAX_SKILL_FILES; i++) write(join(dir, `f${i}.md`), String(i))
    write(join(dir, '.hidden'), 'x')
    write(join(dir, 'node_modules', 'a.js'), 'x')
    expect(skillContent(dir).hash).toMatch(/^[0-9a-f]{64}$/)
    write(join(dir, 'one-more.md'), 'x')
    expect(skillContent(dir).hash).toBeNull()
  })
})
