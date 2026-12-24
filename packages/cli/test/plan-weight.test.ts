// The install plan in the terminal says what the items cost in every conversation (core/cli-install.md R35).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Plan } from '@specialist-agent/core/plan'
import { printPlan } from '../src/install/print.ts'

const item = (id: string, tok?: number, status = 'install') => ({ m: { id, name: id.toUpperCase(), need: [], ...(tok === undefined ? {} : { tok }) }, status, steps: [], why: null, ai: null, reason: 'x' })

function printed(items: ReturnType<typeof item>[]): string {
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void lines.push(String(l)))
  printPlan({ os: 'linux', ai: 'claude', base: '/b', home: '/h', torch: 'cpu', items, prereqs: [], prereqSteps: [], notices: [], warnings: [], installsClaude: false, hasPrereq: () => null, labels: {} } as unknown as Plan)
  return lines.join('\n').replace(/\s+/g, ' ')
}

beforeEach(() => vi.stubEnv('SA_LANG', 'pt'))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('weight in the conversation', () => {
  it('shows each estimate, the total and how many items have none; a skipped item does not count', () => {
    const text = printed([item('a', 120), item('b', 300), item('c'), item('d', 5000, 'skip')])
    expect(text).toContain('A a · ~120 tokens')
    expect(text).toContain('Peso na conversa: cerca de 420 tokens a mais em cada conversa')
    expect(text).toContain('(1 item não tem estimativa.)')
    expect(text).not.toContain('5 mil')
  })

  it('speaks English when the terminal does', () => {
    vi.stubEnv('SA_LANG', 'en')
    expect(printed([item('a', 1200), item('b')])).toContain('about 1.2K more tokens in every conversation, while these items are on. (1 item has no estimate.)')
  })

  it('without any estimate there is no line', () => {
    expect(printed([item('a'), item('b', 0)])).not.toContain('tokens')
  })
})
