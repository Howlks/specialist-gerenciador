// The model and window the agent reads from Claude Code's settings.json, and the contextWindow setting (usage.md R25 to R27).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { createRpc, validSettings } from '../../src/agent/rpc'
import { readContextInfo } from '../../src/agent/scanner'
import { createSettings } from '../../src/agent/store'
import { tempFolder } from '../temp-folder'

function settingsFile(content: string | null) {
  const dir = join(tempFolder('sa-contexto-'), '.claude')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'settings.json')
  if (content !== null) writeFileSync(file, content)
  return file
}

test('the model field and the 1M switch of settings.json give the window, and the file is never written (R25, R26)', () => {
  const content = JSON.stringify({ model: 'claude-opus-4-6[1m]', permissions: { allow: [] } })
  const file = settingsFile(content)
  expect(readContextInfo(file)).toEqual({ model: 'claude-opus-4-6[1m]', window: 1_000_000, reason: 'suffix' })
  // The file is only read: its bytes stay the same.
  expect(readFileSync(file, 'utf8')).toBe(content)
  expect(readContextInfo(settingsFile(JSON.stringify({ model: 'claude-haiku-4-5' })))).toEqual({ model: 'claude-haiku-4-5', window: 200_000, reason: 'older' })
  expect(readContextInfo(settingsFile(JSON.stringify({ model: 'claude-fable-5-2', env: { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' } })))).toEqual({ model: 'claude-fable-5-2', window: 200_000, reason: 'disabled' })
})

test('no settings.json, an unreadable one or one without a model: 1,000,000 with no model (R25)', () => {
  expect(readContextInfo(settingsFile(null))).toEqual({ model: null, window: 1_000_000, reason: 'none' })
  expect(readContextInfo(settingsFile('{ not json'))).toEqual({ model: null, window: 1_000_000, reason: 'none' })
  expect(readContextInfo(settingsFile('{}'))).toEqual({ model: null, window: 1_000_000, reason: 'none' })
  expect(readContextInfo(settingsFile(JSON.stringify({ model: 'opus' })))).toEqual({ model: 'opus', window: 1_000_000, reason: 'unknown' })
})

test('contextWindow: null, 200000 or 1000000 from the window; any other value is dropped, in the call and in the file (settings R1, R3)', () => {
  expect(validSettings({ contextWindow: 200_000 })).toEqual({ contextWindow: 200_000 })
  expect(validSettings({ contextWindow: null })).toEqual({ contextWindow: null })
  expect(validSettings({ contextWindow: 128_000 })).toEqual({})
  expect(validSettings({ contextWindow: '1000000' })).toEqual({})
  const dir = tempFolder('sa-contexto-ajustes-')
  const settingsPath = join(dir, 'app-settings.json')
  writeFileSync(settingsPath, JSON.stringify({ contextWindow: 7 }))
  const s = createSettings({ settingsFile: settingsPath })
  expect(s.get().contextWindow).toBeNull()
  expect(s.set({ contextWindow: 1_000_000 }).contextWindow).toBe(1_000_000)
  expect(JSON.parse(readFileSync(settingsPath, 'utf8')).contextWindow).toBe(1_000_000)
  expect(createSettings({ settingsFile: settingsPath }).get().contextWindow).toBe(1_000_000)
})

test('the context share asks each plugin version once: every window that opens gets the same answer, and a failure is asked again (R24)', async () => {
  let runs = 0
  let answer: { tokens: number | null; text: string } | null = { tokens: 4200, text: 'Always-on: ~4,200 tokens' }
  const entry = { key: 'plugin:p@m', source: 'plugin', id: 'p@m', version: '1.0.0' }
  const c = { entryByKey: (k: string) => (k === entry.key ? entry : null), claude: { details: async () => (runs++, answer) } }
  const rpc = createRpc({ c, ctx: {}, settings: {}, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const details = () => rpc.call('details', ['plugin:p@m'], { languages: [], confirmed: false })
  const both = await Promise.all([details(), details()])
  expect(both).toEqual([answer, answer])
  expect(await details()).toEqual(answer)
  expect(runs).toBe(1)
  // A new version is another answer.
  entry.version = '1.1.0'
  await details()
  expect(runs).toBe(2)
  // A failure is not kept: the next window asks again.
  entry.version = '2.0.0'
  answer = null
  expect(await details()).toBeNull()
  answer = { tokens: 0, text: 'Always-on: ~0 tokens' }
  expect(await details()).toEqual(answer)
  expect(runs).toBe(4)
})
