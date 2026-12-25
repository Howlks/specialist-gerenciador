// specialist-agent rollback: how it finds what to take back. The change itself is in installed-in-terminal.test.ts, with a real git.
import { describe, expect, it } from 'vitest'
import { findRollback } from '../src/commands/rollback.ts'

const SHA = '4d1e0b7a9c2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d'
const entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab', can: { toggle: true, update: true, remove: true, open: true }, ai: 'claude' }
const cursor = { ...entry, key: 'cursor:skill:roblox-game', ai: 'cursor' }
const prev = { key: entry.key, itemId: 'roblox', name: 'Roblox', source: 'skill', version: null, commit: SHA, npm: null, repo: 'b/r', at: '2026-11-06T12:00:00Z', code: 'SA-cm9ibG94', how: 'git' }
const find = (previous: object, target: string) => findRollback({ state: { entries: [entry, cursor], statuses: {}, previous } } as never, target)

describe('roll back from the terminal', () => {
  it('finds by the catalog id, the name or the key, with or without claude:', () => {
    for (const target of ['roblox', 'Roblox', 'skill:roblox-game', 'claude:skill:roblox-game']) expect(find({ [entry.key]: prev }, target)?.entry.key, target).toBe('skill:roblox-game')
    expect(find({ [entry.key]: prev }, 'roblox')?.prev.commit).toBe(SHA)
    expect(find({ [entry.key]: prev }, 'ollama')).toBeNull()
  })

  it('takes the entry that has a kept version when several AIs have the item', () => {
    expect(find({ [cursor.key]: { ...prev, key: cursor.key } }, 'roblox')?.entry.key).toBe('cursor:skill:roblox-game')
    expect(find({ [cursor.key]: { ...prev, key: cursor.key } }, 'skill:roblox-game')).toBeNull()
  })
})
