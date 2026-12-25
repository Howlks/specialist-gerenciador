// The record of what was removed, shared by the window and the terminal (core/cli-update-and-list.md R12).
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyGone, forgetRemoved, pickRemoved, readRemovals, recordRemoval, type Removed } from '../src/node/removals.ts'
import { createFakeHome } from './fake-home.ts'

const files = (home: string, name: string): Removed => {
  const to = join(home, '.specialist-agent', 'trash', name)
  mkdirSync(to, { recursive: true })
  return { id: `claude:skill:${name}`, name, ai: 'claude', kind: 'files', from: join(home, '.claude', 'skills', name), to }
}

describe('the record of the removals', () => {
  it('what one command takes out comes back together, the newest first, and only 20 stay', () => {
    const { home } = createFakeHome()
    const [a, b, c] = [files(home, 'a'), files(home, 'b'), files(home, 'c')]
    recordRemoval(home, [a], '2026-12-01T00:00:00.000Z')
    recordRemoval(home, [b], '2026-12-02T00:00:00.000Z')
    recordRemoval(home, [c], '2026-12-02T00:00:00.000Z')
    expect(readRemovals(home).map((x) => x.items.map((i) => i.name))).toEqual([['b', 'c'], ['a']])
    expect(pickRemoved(home, []).items).toEqual([b, c])
    forgetRemoved(home, [b])
    expect(readRemovals(home).map((x) => x.items.map((i) => i.name))).toEqual([['c'], ['a']])
    for (let n = 0; n < 25; n++) recordRemoval(home, [a], new Date(Date.UTC(2027, 0, 1, 0, n)).toISOString())
    expect(readRemovals(home)).toHaveLength(20)
  })

  it('finds by id, name and catalog id, and says which names have nothing', () => {
    const { home } = createFakeHome()
    const a: Removed = { ...files(home, 'a'), catalogId: 'the-a' }
    recordRemoval(home, [a])
    for (const t of ['claude:skill:a', 'skill:a', 'A', 'the-a']) expect(pickRemoved(home, [t])).toEqual({ items: [a], missing: [] })
    const plugin: Removed = { id: 'claude:plugin:tool@market', name: 'My tool', ai: 'claude', kind: 'plugin', plugin: 'tool@market', scope: 'user', enabled: true }
    recordRemoval(home, [plugin])
    for (const t of ['tool', 'tool@market']) expect(pickRemoved(home, [t]).items).toEqual([plugin])
    expect(pickRemoved(home, ['a', 'zz'])).toEqual({ items: [a], missing: ['zz'] })
  })

  it('a name one command took out of several AIs comes back whole', () => {
    const { home } = createFakeHome()
    const [old, a, b] = [files(home, 'a'), files(home, 'a'), { ...files(home, 'a'), id: 'codex:skill:a', ai: 'codex' as const }]
    recordRemoval(home, [old], '2026-12-01T00:00:00.000Z')
    recordRemoval(home, [a, b, files(home, 'b')], '2026-12-02T00:00:00.000Z')
    expect(pickRemoved(home, ['a', 'codex:skill:a']).items).toEqual([a, b])
  })

  it('a removal whose copies left with the trash gives the turn to the one before', () => {
    const { home } = createFakeHome()
    const [a, b] = [files(home, 'a'), files(home, 'b')]
    recordRemoval(home, [a], '2026-12-01T00:00:00.000Z')
    recordRemoval(home, [b], '2026-12-02T00:00:00.000Z')
    if (b.kind === 'files') rmSync(b.to, { recursive: true })
    expect([copyGone(b), copyGone(a)]).toEqual([true, false])
    expect(pickRemoved(home, []).items).toEqual([a])
  })

  it('a file that cannot be read is an empty record', () => {
    const { home } = createFakeHome()
    const file = join(home, '.specialist-agent', 'removals.json')
    mkdirSync(join(home, '.specialist-agent'), { recursive: true })
    for (const text of ['{ broken', '[]', '{"version":2,"removals":[{"items":[{}]}]}', '{"version":1,"removals":[null,{"items":[]}]}']) {
      writeFileSync(file, text)
      expect(readRemovals(home), text).toEqual([])
    }
    expect(existsSync(file)).toBe(true)
  })
})
