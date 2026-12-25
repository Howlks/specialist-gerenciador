// The warm Claude Code sessions (manager/cache-cost-warning.md R1 to R7), over a fake ~/.claude.
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { costsCache } from '../src/cache-cost'
import { openSessions } from '../src/node/open-sessions'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const MIN = 60_000
const made: string[] = []
afterEach(() => made.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

const answer = (minutesAgo: number, tokens: number, more: object = {}, usage: object = {}) =>
  JSON.stringify({ type: 'assistant', timestamp: new Date(NOW - minutesAgo * MIN).toISOString(), cwd: 'C:\\work\\shop', message: { content: 'SECRET TEXT', usage: { input_tokens: 10, cache_creation_input_tokens: 90, cache_read_input_tokens: tokens - 100, ...usage } }, ...more })

/** histories: file (under projects) to its lines; `old` in minutes since the last write. */
function claudeDir(histories: Record<string, string[]>, old: Record<string, number> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sa-sessions-'))
  made.push(dir)
  for (const [name, lines] of Object.entries(histories)) {
    const file = join(dir, 'projects', name)
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, lines.join('\n') + '\n')
    const at = new Date(NOW - (old[name] ?? 0) * MIN)
    utimesSync(file, at, at)
  }
  return dir
}

const open = (histories: Record<string, string[]>, old?: Record<string, number>) => openSessions({ claudeDir: claudeDir(histories, old), now: NOW })

describe('open sessions', () => {
  test('5 minutes of cache, or 1 hour when the answer wrote a 1-hour cache', () => {
    const r = open({
      'p/a.jsonl': [answer(4, 5000)],
      'p/b.jsonl': [answer(6, 7000)],
      'q/c.jsonl': [answer(50, 9000, {}, { cache_creation: { ephemeral_1h_input_tokens: 20 } })],
    })
    expect(r).toEqual({
      count: 2,
      tokens: 14000,
      sessions: [
        { project: 'shop', tokens: 9000, expires: '2026-12-20T12:10:00.000Z' },
        { project: 'shop', tokens: 5000, expires: '2026-12-20T12:01:00.000Z' },
      ],
    })
  })

  test('the last answer of the main conversation counts; subagents, folders inside and lines without counts do not', () => {
    const r = open({
      'p/a.jsonl': [answer(3, 4000), answer(1, 90000, { isSidechain: true }), '{"type":"user"}', '{ broken "assistant"'],
      'p/sub/agent.jsonl': [answer(1, 80000)],
      'p/none.jsonl': [JSON.stringify({ type: 'assistant', timestamp: new Date(NOW).toISOString(), message: {} })],
    })
    expect(r.sessions.map((s) => s.tokens)).toEqual([4000])
  })

  test('reads the end of a big history, and not one stopped for over an hour', () => {
    const filler = JSON.stringify({ type: 'user', text: 'x'.repeat(1000) })
    const r = open({ 'p/big.jsonl': [answer(2, 1000), ...Array<string>(1100).fill(filler), answer(1, 3000)], 'p/old.jsonl': [answer(1, 5000)] }, { 'p/old.jsonl': 61 })
    expect(r.sessions.map((s) => s.tokens)).toEqual([3000])
  })

  test('lists 5 and adds up all of them; gives no path and no message text', () => {
    const r = open(Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`p${n}/s.jsonl`, [answer(1, n * 1000)]])))
    expect(r.count).toBe(6)
    expect(r.sessions).toHaveLength(5)
    expect(r.tokens).toBe(21000)
    expect(JSON.stringify(r)).not.toMatch(/SECRET|work|jsonl/)
  })

  test('no Claude Code: none', () => {
    expect(openSessions({ claudeDir: join(tmpdir(), 'sa-does-not-exist'), now: NOW })).toEqual({ count: 0, tokens: 0, sessions: [] })
  })
})

test('only what enters an open session costs its cache', () => {
  expect(costsCache('claude', ['mcp', 'plugin', 'agent'])).toBe(false)
  expect(costsCache('claude', ['mcp', 'skill'])).toBe(true)
  expect(costsCache('claude', [])).toBe(false)
  expect(costsCache('cursor', ['skill'])).toBe(false)
})
