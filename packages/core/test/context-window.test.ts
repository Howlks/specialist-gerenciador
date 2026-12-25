// The context window table and the share of it (manager/usage.md R24 to R26).
import { expect, test } from 'vitest'
import { CONTEXT_WINDOW_SOURCES, CONTEXT_WINDOWS, LARGE_WINDOW, SMALL_WINDOW, contextModelFrom, contextShare, contextWindowFor, isContextWindow, parseModel } from '../src/context-window'

test('1,000,000 for Fable and Mythos, Opus 4.7 and later, Sonnet 5 and later and Haiku 5.5; 200,000 for older models (R25)', () => {
  const large = ['claude-fable-5', 'claude-fable-5-2', 'claude-mythos-5-1', 'claude-opus-4-7', 'claude-opus-4-8', 'claude-opus-5', 'claude-opus-5-5', 'claude-sonnet-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']
  for (const m of large) expect(contextWindowFor(m), m).toEqual({ window: LARGE_WINDOW, reason: 'model' })
  const small = ['claude-opus-4-6', 'claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-sonnet-4-5-20250929', 'claude-opus-4-1-20250805', 'claude-opus-4-20250514', 'claude-3-5-sonnet-20241022', 'claude-3-opus-20240229', 'claude-3-7-sonnet-latest']
  for (const m of small) expect(contextWindowFor(m), m).toEqual({ window: SMALL_WINDOW, reason: 'older' })
})

// Every model of the two pages in CONTEXT_WINDOW_SOURCES, as read on 2026-12-24. When a model comes out, read the pages
// again, then change this list, the table and the date.
test('every model in the official documentation has its documented window (R25)', () => {
  expect(CONTEXT_WINDOW_SOURCES.checkedOn).toBe('2026-12-24')
  const documented = {
    [LARGE_WINDOW]: ['fable-5', 'fable-5-1', 'fable-5-2', 'mythos-5', 'mythos-5-1', 'mythos-5-2', 'opus-4-7', 'opus-4-8', 'opus-5', 'opus-5-5', 'opus-5-6', 'sonnet-5', 'sonnet-5-5', 'sonnet-5-6', 'haiku-5-5', 'opus-4-6[1m]', 'sonnet-4-6[1m]'],
    [SMALL_WINDOW]: ['opus-4-6', 'sonnet-4-6', 'opus-4-5', 'opus-4-1', 'opus-4', 'sonnet-4-5', 'sonnet-4', 'haiku-4-5'],
  }
  for (const [window, models] of Object.entries(documented)) for (const m of models) expect(contextWindowFor(`claude-${m}`).window, m).toBe(Number(window))
})

test('Opus 4.6 and Sonnet 4.6 reach 1,000,000 only with the [1m] suffix; an older model does not (R25)', () => {
  expect(contextWindowFor('claude-opus-4-6[1m]')).toEqual({ window: LARGE_WINDOW, reason: 'suffix' })
  expect(contextWindowFor('claude-sonnet-4-6[1M]')).toEqual({ window: LARGE_WINDOW, reason: 'suffix' })
  expect(contextWindowFor('claude-sonnet-4-5[1m]')).toEqual({ window: SMALL_WINDOW, reason: 'older' })
  expect(contextWindowFor('claude-opus-4-7[1m]')).toEqual({ window: LARGE_WINDOW, reason: 'model' })
})

test('CLAUDE_CODE_DISABLE_1M_CONTEXT makes every model 200,000 (R25)', () => {
  for (const m of ['claude-fable-5-2', 'claude-opus-4-6[1m]', 'opus', null]) expect(contextWindowFor(m, { disable1m: true })).toEqual({ window: SMALL_WINDOW, reason: 'disabled' })
})

test('an unknown model, an alias without a version and no model at all count as 1,000,000 (R25)', () => {
  expect(contextWindowFor('opus')).toEqual({ window: LARGE_WINDOW, reason: 'unknown' })
  expect(contextWindowFor('sonnet[1m]')).toEqual({ window: LARGE_WINDOW, reason: 'unknown' })
  expect(contextWindowFor('gpt-x')).toEqual({ window: LARGE_WINDOW, reason: 'unknown' })
  expect(contextWindowFor(null)).toEqual({ window: LARGE_WINDOW, reason: 'none' })
  expect(contextWindowFor('  ')).toEqual({ window: LARGE_WINDOW, reason: 'none' })
})

test('model ids with a cloud prefix, a date or the older order are read (R25)', () => {
  expect(parseModel('us.anthropic.claude-sonnet-4-6-v1:0')).toEqual({ family: 'sonnet', version: [4, 6], suffix1m: false })
  expect(parseModel('anthropic.claude-3-5-sonnet-20240620-v1:0')).toEqual({ family: 'sonnet', version: [3, 5], suffix1m: false })
  expect(parseModel('claude-opus-4-20250514')).toEqual({ family: 'opus', version: [4, 0], suffix1m: false })
  expect(parseModel('Claude-Opus-4-6[1m]')).toEqual({ family: 'opus', version: [4, 6], suffix1m: true })
  expect(parseModel('haiku')).toEqual({ family: 'haiku', version: null, suffix1m: false })
  expect(parseModel('')).toBeNull()
  expect(parseModel('gpt-x')).toBeNull()
})

test('settings.json: the model field and the 1M switch in env, with nothing else read (R26)', () => {
  expect(contextModelFrom({ model: 'claude-opus-4-7', env: { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' } })).toEqual({ model: 'claude-opus-4-7', disable1m: true })
  expect(contextModelFrom({ env: { CLAUDE_CODE_DISABLE_1M_CONTEXT: 'true' } })).toEqual({ model: null, disable1m: true })
  expect(contextModelFrom({ model: 'opus', env: { CLAUDE_CODE_DISABLE_1M_CONTEXT: '0' } })).toEqual({ model: 'opus', disable1m: false })
  expect(contextModelFrom(null)).toEqual({ model: null, disable1m: false })
  expect(contextModelFrom({ model: 42, env: [] })).toEqual({ model: null, disable1m: false })
})

test('the share in whole percent, and "under 1%" when there is something (R24)', () => {
  expect(contextShare(20_000, SMALL_WINDOW)).toEqual({ percent: 10, under1: false })
  expect(contextShare(20_000, LARGE_WINDOW)).toEqual({ percent: 2, under1: false })
  expect(contextShare(500, LARGE_WINDOW)).toEqual({ percent: 0, under1: true })
  expect(contextShare(0, LARGE_WINDOW)).toEqual({ percent: 0, under1: false })
  expect(CONTEXT_WINDOWS.every(isContextWindow)).toBe(true)
  expect(isContextWindow(128_000)).toBe(false)
  expect(isContextWindow(null)).toBe(false)
})
