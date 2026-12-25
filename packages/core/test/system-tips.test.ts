// The system tips (docs/specs/manager/system-tips.md R1 to R8): what enters each tip, its limits, one tip per entry and the order.
import { describe, expect, test } from 'vitest'
import { type TipEntry, type TipsInput, projectScopeCommand, systemTips, tipsSavings, validDismissedTips } from '../src/system-tips'

const TODAY = '2026-12-24'
const ago = (days: number) => new Date(Date.parse(TODAY) - days * 864e5).toISOString()
const e = (key: string, o: Partial<TipEntry> = {}): TipEntry => ({ key, source: key.split(':')[0]!, enabled: true, canToggle: true, canRemove: true, idle: true, uses30: 10, uses90: 30, tokens: 500, ...o })
const run = (entries: TipEntry[], o: Partial<TipsInput> = {}) => systemTips({ entries, today: TODAY, historyRead: true, activeFolders: 0, ...o })
const ids = (entries: TipEntry[], o: Partial<TipsInput> = {}) => run(entries, o).map((t) => t.id)

describe('unused (R4)', () => {
  test('enabled, 0 uses, 100 tokens or more, with the last use in the reason', () => {
    expect(run([e('skill:a', { uses30: 0, tokens: 100, last: '2026-10-01' })])).toEqual([
      { id: 'unused:skill:a', type: 'unused', keys: ['skill:a'], target: 'skill:a', reason: { type: 'unused', last: '2026-10-01' }, saves: 100, action: 'disable' },
    ])
  })
  test.each<[string, Partial<TipEntry>, Partial<TipsInput>]>([
    ['99 tokens', { tokens: 99 }, {}],
    ['no number', { tokens: undefined }, {}],
    ['one use', { uses30: 1 }, {}],
    ['no usage to read', { uses30: null }, {}],
    ['no history read', {}, { historyRead: false }],
    ['installed 13 days ago', { installedAt: ago(13) }, {}],
    ['off', { enabled: false }, {}],
    ['weighs nothing on the context', { idle: false }, {}],
  ])('%s: no tip', (_, patch, input) => {
    expect(ids([e('skill:a', { uses30: 0, tokens: 200, ...patch })], input)).toEqual([])
  })
  test('installed 14 days ago counts', () => {
    expect(ids([e('skill:a', { uses30: 0, installedAt: ago(14) })])).toEqual(['unused:skill:a'])
  })
})

describe('heavy (R5)', () => {
  test('1,000 tokens or more with 4 uses or fewer', () => {
    expect(run([e('mcp:a', { tokens: 1000, uses30: 4 })])[0]).toMatchObject({ id: 'heavy:mcp:a', reason: { type: 'heavy', uses: 4 }, saves: 1000, action: 'disable' })
    for (const o of [{ tokens: 999, uses30: 4 }, { tokens: 1000, uses30: 5 }, { tokens: 1000, uses30: null }, { tokens: 1000, uses30: 1, canToggle: false }, { tokens: 1000, uses30: 1, installedAt: ago(13) }] as Partial<TipEntry>[]) expect(ids([e('mcp:a', o)])).toEqual([])
  })
  test('with no history read only the tokens count, and the reason says no number of uses', () => {
    expect(run([e('mcp:a', { tokens: 1000, uses30: 0 })], { historyRead: false })[0]!.reason).toEqual({ type: 'heavy', uses: null })
  })
})

test('an agent is switched off like a skill, even when it cannot run here (R8)', () => {
  expect(run([e('agent:a', { uses30: 0, tokens: 100 })])[0]).toMatchObject({ id: 'unused:agent:a', action: 'disable' })
  expect(run([e('folder:a', { source: 'agent', cannotRun: true })])[0]).toMatchObject({ type: 'cannot-run', action: 'disable' })
})

describe('duplicate (R6)', () => {
  const pair = (a: Partial<TipEntry>, b: Partial<TipEntry>, o: Partial<TipsInput> = {}) => run([e('plugin:a', { itemId: 'x', ...a }), e('skill:b', { itemId: 'x', ...b })], o)
  test('off goes the least used, then the heaviest, then the greater key', () => {
    expect(pair({ uses30: 1 }, { uses30: 9 })[0]).toMatchObject({ id: 'duplicate:plugin:a|skill:b', target: 'plugin:a', reason: { type: 'duplicate', other: 'skill:b', because: 'same-item' } })
    expect(pair({ uses30: 9 }, { uses30: null })[0]!.target).toBe('skill:b')
    expect(pair({ tokens: 600 }, { tokens: 500 })[0]).toMatchObject({ target: 'plugin:a', saves: 600 })
    expect(pair({}, {})[0]!.target).toBe('skill:b')
  })
  test('the order of the entries does not change the choice', () => {
    const a = e('plugin:a', { itemId: 'x' })
    const b = e('skill:b', { itemId: 'x' })
    expect(run([a, b])).toEqual(run([b, a]))
  })
  test('the catalog pair counts from either side; two plugins of the same item and an entry that is off do not', () => {
    const equivalents = (id: string) => (id === 'x' ? ['y'] : [])
    expect(pair({}, { itemId: 'y' }, { equivalents })[0]!.reason).toMatchObject({ because: 'equivalent' })
    expect(pair({ itemId: 'y' }, {}, { equivalents })[0]!.reason).toMatchObject({ because: 'equivalent' })
    expect(ids([e('plugin:a', { itemId: 'x' }), e('plugin:b', { itemId: 'x' })])).toEqual([])
    expect(pair({ enabled: false }, {})).toEqual([])
    expect(pair({ itemId: null }, { itemId: null })).toEqual([])
  })
})

describe('scope (R7)', () => {
  const plugin = (o: Partial<TipEntry> = {}) => e('plugin:a', { scope: 'user', uses90: 5, folders: { shop: 5 }, ...o })
  test('5 uses in one folder, with 3 folders active', () => {
    expect(run([plugin()], { activeFolders: 3 })[0]).toMatchObject({ id: 'scope:plugin:a', reason: { type: 'scope', folder: 'shop', uses: 5 }, action: 'copy-command' })
    expect(ids([plugin()], { activeFolders: 2 })).toEqual([])
    for (const o of [{ uses90: 4, folders: { shop: 4 } }, { folders: { shop: 3, blog: 2 } }, { scope: 'project' }, { enabled: false }] as Partial<TipEntry>[]) expect(ids([plugin(o)], { activeFolders: 3 })).toEqual([])
  })
})

describe('cannot-run (R8)', () => {
  test('disables what switches, removes a folder or a program, and leaves the rest out', () => {
    const tips = run([
      e('skill:a', { cannotRun: true }),
      e('folder:b', { cannotRun: true, enabled: null, canToggle: false, tokens: undefined }),
      e('program:c', { cannotRun: true, enabled: null, canToggle: false, canRemove: false }),
      e('skill:d', { cannotRun: true, enabled: false }),
    ])
    expect(tips.map((t) => [t.id, t.action, t.saves])).toEqual([['cannot-run:skill:a', 'disable', 500], ['cannot-run:folder:b', 'remove', 0]])
  })
})

test('an entry goes into one tip only, the one of the highest priority (R2)', () => {
  const both = { itemId: 'x', uses30: 0, tokens: 2000, scope: 'user', uses90: 6, folders: { shop: 6 } }
  expect(ids([e('plugin:a', { ...both, cannotRun: true }), e('skill:b', both)], { activeFolders: 3 })).toEqual(['cannot-run:plugin:a', 'unused:skill:b'])
  expect(ids([e('plugin:a', both), e('skill:b', both)], { activeFolders: 3 })).toEqual(['duplicate:plugin:a|skill:b'])
  expect(ids([e('plugin:a', both)], { activeFolders: 3 })).toEqual(['unused:plugin:a'])
  expect(ids([e('plugin:a', { ...both, uses30: 2 })], { activeFolders: 3 })).toEqual(['heavy:plugin:a'])
})

test('the greatest saving first, then the priority, then the id (R3); the sum counts each entry once (R13)', () => {
  const tips = run([e('skill:b', { uses30: 0 }), e('skill:a', { uses30: 0 }), e('skill:c', { cannotRun: true }), e('mcp:d', { tokens: 9000, uses30: 1 })])
  expect(tips.map((t) => t.id)).toEqual(['heavy:mcp:d', 'cannot-run:skill:c', 'unused:skill:a', 'unused:skill:b'])
  expect(tipsSavings(tips)).toBe(10500)
  expect(tipsSavings([...tips, tips[0]!])).toBe(10500)
})

test('the command of R15 and what the settings accept (R16)', () => {
  expect(projectScopeCommand('a@b')).toBe('claude plugin install a@b --scope project')
  expect(validDismissedTips(['x'])).toBe(true)
  for (const bad of [null, 'x', [''], [1], ['x'.repeat(201)], Array(201).fill('x')]) expect(validDismissedTips(bad)).toBe(false)
})