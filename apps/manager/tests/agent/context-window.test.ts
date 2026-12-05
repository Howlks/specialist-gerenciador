// The model and window the agent reads from Claude Code's settings.json, and the contextWindow setting (usage.md R25 to R27).
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { validSettings } from '../../src/agent/rpc'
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
  const file = settingsFile(JSON.stringify({ model: 'claude-opus-4-6[1m]', permissions: { allow: [] } }))
  const before = statSync(file).mtimeMs
  expect(readContextInfo(file)).toEqual({ model: 'claude-opus-4-6[1m]', window: 1_000_000, reason: 'suffix' })
  expect(statSync(file).mtimeMs).toBe(before)
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ model: 'claude-opus-4-6[1m]', permissions: { allow: [] } })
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
