/** @vitest-environment jsdom */
// The "desconhecido" status explains the reason (no git, no npm, marketplace not updated) in Portuguese and English.
import { describe, expect, test } from 'vitest'
import { statusHint } from '../../src/interface/src/components/StatusPill'
import { translator } from '../../src/interface/src/i18n'

describe('status reason', () => {
  test('each check reason has text in both languages; without a known reason, the status text counts', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl } = translator(lang)
      const general = tl('sd.desconhecido')
      for (const reason of ['no-git', 'git-failed', 'no-npm', 'npm-failed', 'no-claude', 'marketplace-failed']) {
        const txt = statusHint({ status: 'desconhecido', reason }, tl)
        expect(txt).not.toBe(general)
        expect(txt).not.toContain('sd.why')
      }
      expect(statusHint({ status: 'desconhecido' }, tl)).toBe(general)
      expect(statusHint({ status: 'parado', reason: 'stale' }, tl)).toBe(tl('sd.parado'))
    }
    expect(statusHint({ status: 'desconhecido', reason: 'no-git' }, translator('pt').tl)).toContain('Git')
    expect(statusHint({ status: 'desconhecido', reason: 'no-git' }, translator('en').tl)).toContain('Git')
  })
})
