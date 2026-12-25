// The context budget (core/context-budget.md) in a fake home: the ceiling, the order of the proposal and the usage index.
import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { AIS } from 'specialist-context'
import { budgetOf, contextStatus } from '../src/node/context-budget.ts'
import { createContextController } from '../src/node/context-controller.ts'
import { USAGE_INDEX_VERSION, readUsageIndex, usesOfItem, usesSince } from '../src/usage-index.ts'
import { createFakeHome, snapshot, write } from './fake-home.ts'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const open = (env: Record<string, string> = {}) => {
  const h = createFakeHome()
  return { h, ctl: createContextController({ home: h.home, project: h.project, env, os: 'linux', catalog: null }) }
}
const usage = (h: ReturnType<typeof createFakeHome>, days: Record<string, Record<string, number>>, updatedAt = '2026-12-20T10:00:00Z', version = USAGE_INDEX_VERSION) =>
  write(join(h.home, '.specialist-agent', 'usage.json'), { version, updatedAt, files: { a: { offset: 1, days } } })

describe('the ceiling (R1)', () => {
  it("the project's beats the person's, which beats the default; an invalid value or a broken file is ignored", () => {
    const { h, ctl } = open()
    for (const ai of AIS) expect(budgetOf(ctl, ai), ai).toEqual({ tokens: 10_000, source: 'default' })
    ctl.setBudget('claude', 900)
    expect(budgetOf(ctl, 'claude')).toEqual({ tokens: 900, source: 'profiles' })
    const file = join(h.project, 'specialist.json')
    write(file, { version: 1, items: [], budget: { claude: 500, cursor: -1, codex: '7' } })
    expect(budgetOf(ctl, 'claude')).toEqual({ tokens: 500, source: 'project' })
    for (const ai of ['cursor', 'codex'] as const) expect(budgetOf(ctl, ai)!.source).toBe('default')
    write(file, '{ broken')
    expect(budgetOf(ctl, 'claude')!.source).toBe('profiles')
  })
})

describe('the proposal (R4 to R6)', () => {
  const ORDER = (r: ReturnType<typeof contextStatus>) => r.proposal!.items.map((i) => i.name)

  it('with usage, the least used first, then the heaviest; it stops at the item that reaches the ceiling', () => {
    const { h, ctl } = open()
    ctl.setBudget('claude', 1)
    usage(h, { '2026-12-19': { 'skill:sql-helper': 3, 'cmd:frontend-ui': 1, 'skill:vid:subtitles': 9, 'skill:manual-only': 1 }, '2026-10-01': { 'skill:remotion-video': 50 } })
    const before = snapshot(h.root)
    const all = contextStatus(ctl, 'claude', { now: NOW })
    expect(snapshot(h.root)).toEqual(before)
    expect(all.usageDays).toBe(30)
    const uses = all.proposal!.items.map((i) => i.uses!)
    expect(uses).toEqual([...uses].sort((a, b) => a - b))
    const at = (name: string) => ORDER(all).indexOf(name)
    expect(at('remotion-video')).toBeGreaterThanOrEqual(0)
    expect(at('remotion-video')).toBeLessThan(at('frontend-ui'))
    expect(at('frontend-ui')).toBeLessThan(at('sql-helper'))
    expect(at('sql-helper')).toBeLessThan(at('vid@mkt'))
    // Costs nothing, has hooks, or belongs to the project: never proposed.
    for (const name of ['manual-only', 'hooky@mkt', 'proj-skill']) expect(at(name)).toBe(-1)
    expect(all.proposal!.fits).toBe(false)
    ctl.setBudget('claude', all.total - 1)
    const one = contextStatus(ctl, 'claude', { now: NOW })
    expect(one.proposal!.items).toHaveLength(1)
    expect(one.proposal).toMatchObject({ fits: true, totalAfter: one.total - one.proposal!.tokens, command: `specialist-agent library store ${one.proposal!.items[0]!.id} --ai claude`, undo: `specialist-agent library return ${one.proposal!.items[0]!.id} --ai claude` })
    ctl.setBudget('claude', all.total)
    expect(contextStatus(ctl, 'claude', { now: NOW }).proposal).toBeNull()
  })

  it('without a recent index of this version, or in another AI, the order is by weight and the uses are null', () => {
    const { h, ctl } = open()
    ctl.setBudget('claude', 1)
    ctl.setBudget('cursor', 1)
    const check = (ai: 'claude' | 'cursor') => {
      const r = contextStatus(ctl, ai, { now: NOW })
      expect(r.usageDays).toBeNull()
      expect(r.proposal!.items.every((i) => i.uses === null)).toBe(true)
      const tokens = r.proposal!.items.map((i) => i.tokens)
      expect(tokens).toEqual([...tokens].sort((a, b) => b - a))
    }
    check('claude')
    usage(h, { '2026-12-19': { 'skill:sql-helper': 3 } }, '2026-12-01T10:00:00Z')
    check('claude')
    usage(h, { '2026-12-19': { 'skill:sql-helper': 3 } }, undefined, 1)
    check('claude')
    usage(h, { '2026-12-19': { 'skill:cursor-web': 3 } })
    check('cursor')
  })

  it('a connector only listed by name is not proposed; with tool search off it is, and the tip comes', () => {
    const measured = (env: Record<string, string>) => {
      const { ctl } = open(env)
      ctl.setBudget('claude', 1)
      return contextStatus(ctl, 'claude', { now: NOW })
    }
    const on = measured({})
    expect(on.toolSearch).toBeNull()
    expect(on.proposal!.items.some((i) => i.kind === 'mcp')).toBe(false)
    const off = measured({ ENABLE_TOOL_SEARCH: 'false' })
    expect(off.toolSearch).toMatch(/^ENABLE_TOOL_SEARCH=false/)
    expect(off.proposal!.items.some((i) => i.kind === 'mcp')).toBe(true)
  })

  it('what the team policy requires is never proposed', () => {
    const h = createFakeHome()
    const m = { id: 'sql-helper', name: 'sql-helper', repo: 'a/b', kind: 'skill', cats: [], i: { t: 'cmd', c: [] } }
    const ctl = createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog: { items: [m], packs: [] } as never })
    ctl.setBudget('claude', 1)
    const policy = [{ scope: 'machine' as const, file: '/p.json', policy: { version: 1 as const, forbidden: { items: [], owners: [] }, required: ['sql-helper'] } }]
    expect(ORDER(contextStatus(ctl, 'claude', { now: NOW }))).toContain('sql-helper')
    expect(ORDER(contextStatus(ctl, 'claude', { now: NOW, policy, policyItems: { 'sql-helper': m as never } }))).not.toContain('sql-helper')
  })
})

describe('the usage index', () => {
  it('counts from a day on, and only this version is read', () => {
    const index = readUsageIndex({ version: 2, files: { a: { offset: 0, days: { '2026-12-01': { 'skill:x': 1 }, '2026-12-10': { 'skill:x': 2 } } }, b: { offset: 0, days: { '2026-12-11': { 'skill:x': 4 } } } } })!
    expect(usesSince(index, '2026-12-10')).toEqual({ 'skill:x': 6 })
    for (const bad of [null, 'x', { version: 1, files: {} }, { version: 2, files: [] }]) expect(readUsageIndex(bad)).toBeNull()
  })

  it('each kind has its keys; a plugin counts what is under its name only', () => {
    const count = { 'skill:a': 1, 'cmd:a': 2, 'agent:a': 4, 'mcp:my_srv': 8, 'skill:p:x': 16, 'plugin:p_srv': 32, 'skill:pp:x': 64 }
    expect(usesOfItem({ kind: 'skill', name: 'a' }, count)).toBe(3)
    expect(usesOfItem({ kind: 'command', name: 'a' }, count)).toBe(2)
    expect(usesOfItem({ kind: 'agent', name: 'a' }, count)).toBe(4)
    expect(usesOfItem({ kind: 'mcp', name: 'my.srv' }, count)).toBe(8)
    expect(usesOfItem({ kind: 'plugin', name: 'p@mkt' }, count)).toBe(48)
    expect(usesOfItem({ kind: 'instructions', name: 'a' }, count)).toBe(0)
  })
})
