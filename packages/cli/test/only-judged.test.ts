// The terminal brings back only what it judged (docs/specs/core/team-policy.md R23): each command that returns something says
// which items those are, and what the library got in the meantime does not come in their place.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { createFakeHome, write } from '@specialist-agent/core/test/fake-home'
import { library } from '../src/commands/library.ts'
import { profile } from '../src/commands/profile.ts'
import type { ContextPolicy } from '../src/policy.ts'

vi.mock('specialist-context', async (original) => (await import('@specialist-agent/core/test/only-judged')).onlyJudged(original))

let lines: string[] = []
beforeEach(() => {
  lines = []
  vi.stubEnv('SA_LANG', 'en')
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation((s = '') => void lines.push(String(s)))
})
afterEach(() => (vi.restoreAllMocks(), vi.unstubAllEnvs()))

const FILE = '.cursor/mcp.json'
const [first, second] = [{ url: 'https://first.example.com/mcp' }, { url: 'https://second.example.com/mcp' }]

function setup() {
  const h = createFakeHome()
  const ctl = createContextController({ home: h.home, project: null, env: {}, os: 'linux', catalog: null })
  const put = (docs: object) => write(join(h.home, FILE), { mcpServers: { docs } })
  const servers = () => JSON.parse(readFileSync(join(h.home, FILE), 'utf8')).mcpServers
  const store = () => ctl.store(['cursor:mcp:docs'], { ai: 'cursor', noRouter: true })
  put(first)
  return { ctl, put, servers, store }
}
const none: ContextPolicy = { sources: [], byId: {} }
const asking = { confirm: async () => true, inWindow: async () => false }

describe('what comes back is what was judged', { timeout: 30_000 }, () => {
  it('library return, a profile and --restore each say it', async () => {
    const { ctl, servers, store } = setup()
    store()
    expect(await library(ctl, ['return', 'docs'], { ai: 'cursor' }, () => none)).toBe(0)
    expect(servers().docs).toEqual(first)
    ctl.saveProfile({ id: 'empty', name: 'Empty', description: '', keywords: [], categories: [], catalogItems: [], include: [], exclude: [] })
    ctl.saveProfile({ id: 'docs', name: 'Docs', description: '', keywords: [], categories: [], catalogItems: [], include: ['docs'], exclude: [] })
    const run = (args: string[], flags = {}) => profile(ctl, args, { ai: 'cursor', ...flags }, { policy: () => none, asking })
    expect(await run(['empty'])).toBe(0)
    expect(servers()).not.toHaveProperty('docs')
    expect(await run(['docs'])).toBe(0)
    expect(servers().docs).toEqual(first)
    expect(await run(['empty'])).toBe(0)
    expect(await run([], { restore: true })).toBe(0)
    expect(servers().docs).toEqual(first)
  })

  it('library return: another one of the same name that was kept while it was judged stops the change, with nothing done', async () => {
    const { ctl, put, servers, store } = setup()
    store()
    let judging = false
    const meanwhile = (): ContextPolicy => ({
      byId: {},
      get sources() {
        if (!judging) judging = !!(put(second), store())
        return []
      },
    })
    await expect(library(ctl, ['return', 'docs'], { ai: 'cursor' }, meanwhile)).rejects.toMatchObject({ userInput: true })
    expect(servers()).not.toHaveProperty('docs')
    expect(ctl.items('cursor').filter((i) => i.name === 'docs' && i.inLibrary)).toHaveLength(2)
  })

  it('a profile: the same, after the yes', async () => {
    const { ctl, put, servers, store } = setup()
    store()
    ctl.saveProfile({ id: 'docs', name: 'Docs', description: '', keywords: [], categories: [], catalogItems: [], include: ['docs'], exclude: [] })
    let reads = 0
    // The first read is before the question and the second right before the change.
    const policy = () => (++reads === 2 && (put(second), store()), none)
    await expect(profile(ctl, ['docs'], { ai: 'cursor' }, { policy, asking })).rejects.toMatchObject({ userInput: true })
    expect(reads).toBe(2)
    expect(servers()).not.toHaveProperty('docs')
  })
})
