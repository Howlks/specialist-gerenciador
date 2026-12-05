/** @vitest-environment jsdom */
// "Seus itens ocupam cerca de N% do contexto antes da primeira mensagem" (usage.md R24 to R27): the sum of the R13 numbers,
// the window of the default model or the one picked, the items left out, and both languages.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ContextInfo, Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { ContextShare } from '../../src/interface/src/features/usage/ContextShare'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { fmtNum } from '../../src/interface/src/lib/format'
import { contextTokens } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

// Intl puts a non-breaking space in "20 mil"; the DOM text is matched with plain spaces.
const byText = (text: string) => screen.getByText(text.replace(/\s+/g, ' '))

const can = { toggle: true, update: false, remove: true, open: true }
const inv = (o: Partial<NonNullable<Entry['inventory']>> = {}) => ({ skills: [], commands: [], agents: [], mcp: [], ...o })
const skill = (id: string, tokens: number | undefined, enabled = true): Entry => ({ key: 'skill:' + id, source: 'skill', id, name: id, itemId: null, kind: 'skill', enabled, can, ...(tokens === undefined ? {} : { tokens }) })
const plugin = (id: string, o: Partial<Entry> = {}): Entry => ({ key: 'plugin:' + id, source: 'plugin', id, name: id, itemId: null, kind: 'plugin', enabled: true, can, inventory: inv({ skills: ['s'] }), ...o })
const mcp = (id: string): Entry => ({ key: 'mcp:' + id, source: 'mcp', id, name: id, itemId: null, kind: 'mcp', enabled: true, can })

async function setup({ lang = 'pt' as 'pt' | 'en', entries = [] as Entry[], context = undefined as ContextInfo | undefined, contextWindow = null as number | null, pluginTokens = {} as Record<string, number | null> } = {}) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  const base = initialState(boot)
  const api = {
    ...demo,
    details: vi.fn(async (key: string) => ({ tokens: pluginTokens[key] ?? null })),
    settings: vi.fn(async (patch: { contextWindow?: number | null }) => ({ settings: { ...base.settings, ...patch }, lang, paths: base.paths })),
  }
  const store = createStore({ ...base, lang, settings: { ...base.settings, contextWindow }, scan: { ...base.scan, entries, ...(context ? { context } : {}) } })
  render(
    <AppProvider store={store} api={api as never}>
      <ContextShare />
    </AppProvider>,
  )
  return { api, store, T: lang === 'pt' ? pt : en }
}

test('the sum takes the R13 numbers of what is enabled; a connector and a plugin with no number stay out and the note says how many (R24)', () => {
  const entries = [skill('a', 1200), skill('zero', 0), skill('off', 900, false), skill('sem', undefined), plugin('p@m'), plugin('q@m'), plugin('mod@m', { kind: 'mod' }), plugin('vazio@m', { inventory: inv() }), mcp('db')]
  const r = contextTokens(entries, { 'plugin:p@m': { tokens: 3000 }, 'plugin:q@m': { tokens: null } })
  expect(r).toEqual({ tokens: 4200, outside: 3, measuring: 0, toLoad: [] })
  // A plugin not asked yet is measuring and goes to the queue; one being asked (null) is measuring too.
  expect(contextTokens([plugin('p@m'), plugin('q@m')], { 'plugin:q@m': null })).toEqual({ tokens: 0, outside: 0, measuring: 2, toLoad: ['plugin:p@m'] })
  // A plugin Claude Code measured at 0 tokens has an estimate (0), like a 0-token skill: in the sum, not "sem estimativa".
  expect(contextTokens([plugin('zero@m'), skill('a', 100)], { 'plugin:zero@m': { tokens: 0 } })).toEqual({ tokens: 100, outside: 0, measuring: 0, toLoad: [] })
})

test('the share against the default model window, with the token count, the model and the items left out, in Portuguese and English (R24 to R26)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const entries = [skill('a', 15_000), skill('b', 5_000), mcp('db')]
    const { T } = await setup({ lang, entries, context: { model: 'claude-haiku-4-5', window: 200_000, reason: 'older' } })
    const share = T['ctx.share'] as (p: number, n: string, w: string) => string
    const num = (n: number) => fmtNum(n, lang)
    expect(byText(share(10, num(20_000), (T['ctx.small'] as string)))).toBeTruthy()
    const note = document.body.textContent || ''
    expect(note).toContain((T['ctx.whyModel'] as (m: string, w: string) => string)('claude-haiku-4-5', (T['ctx.small'] as string)))
    expect(note).toContain((T['ctx.outside'] as (m: number) => string)(1))
    expect(note).toContain(T['ctx.estimate'] as string)
    expect(note).toContain(T['ctx.session'] as string)
    cleanup()
  }
})

test('"Janela de contexto" saves the picked window, which replaces the model one; "Do modelo" goes back (R27)', async () => {
  const entries = [skill('a', 20_000)]
  const { api, store, T } = await setup({ entries, context: { model: 'claude-opus-4-7', window: 1_000_000, reason: 'model' } })
  expect(byText((T['ctx.share'] as (p: number, n: string, w: string) => string)(2, fmtNum(20_000, 'pt'), (pt['ctx.large'] as string)))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: T['ctx.small'] as string }))
  await waitFor(() => expect(api.settings).toHaveBeenCalledWith({ contextWindow: 200_000 }))
  await waitFor(() => expect(byText((T['ctx.share'] as (p: number, n: string, w: string) => string)(10, fmtNum(20_000, 'pt'), (pt['ctx.small'] as string)))).toBeTruthy())
  expect(document.body.textContent).toContain((T['ctx.whyPicked'] as (w: string) => string)((pt['ctx.small'] as string)))
  expect(store.get().settings.contextWindow).toBe(200_000)
  fireEvent.click(screen.getByRole('button', { name: T['ctx.auto'] as string }))
  await waitFor(() => expect(api.settings).toHaveBeenLastCalledWith({ contextWindow: null }))
})

test('under 1%, the 1M switch, an unknown model and no model each say why (R24, R25)', async () => {
  const entries = [skill('a', 500)]
  const { T } = await setup({ entries, context: { model: 'opus', window: 1_000_000, reason: 'unknown' } })
  expect(byText((T['ctx.shareUnder'] as (n: string, w: string) => string)(fmtNum(500, 'pt'), (pt['ctx.large'] as string)))).toBeTruthy()
  expect(document.body.textContent).toContain((T['ctx.whyUnknown'] as (m: string, w: string) => string)('opus', (pt['ctx.large'] as string)))
  cleanup()
  await setup({ entries, context: { model: 'claude-opus-4-7', window: 200_000, reason: 'disabled' } })
  expect(document.body.textContent).toContain((T['ctx.whyDisabled'] as (w: string) => string)((pt['ctx.small'] as string)))
  cleanup()
  await setup({ entries })
  expect(document.body.textContent).toContain((T['ctx.whyNone'] as (w: string) => string)((pt['ctx.large'] as string)))
})

test('plugin numbers are fetched one at a time without opening the drawer, and nothing shows with nothing that weighs on the context (R24)', async () => {
  const { api } = await setup({ entries: [plugin('p@m'), skill('a', 1000)], pluginTokens: { 'plugin:p@m': 9000 } })
  await waitFor(() => expect(api.details).toHaveBeenCalledWith('plugin:p@m'))
  await waitFor(() => expect(byText((pt['ctx.share'] as (p: number, n: string, w: string) => string)(1, fmtNum(10_000, 'pt'), (pt['ctx.large'] as string)))).toBeTruthy())
  cleanup()
  await setup({ entries: [skill('off', 900, false)] })
  expect(document.body.textContent).toBe('')
})
