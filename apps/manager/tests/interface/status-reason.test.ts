/** @vitest-environment jsdom */
// The "desconhecido" status explains the reason (no git, no npm, marketplace not updated) in Portuguese and English.
import { describe, expect, test } from 'vitest'
import { statusHint } from '../../src/interface/src/components/StatusPill'
import { translator } from '../../src/interface/src/i18n'

describe('status reason', () => {
  test('each check reason has text in both languages; without a known reason, the status text counts', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl } = translator(lang)
      const general = tl('sd.unknown')
      for (const reason of ['no-git', 'git-failed', 'no-npm', 'npm-failed', 'no-claude', 'marketplace-failed']) {
        const txt = statusHint({ status: 'unknown', reason }, tl)
        expect(txt).not.toBe(general)
        expect(txt).not.toContain('sd.why')
      }
      expect(statusHint({ status: 'unknown' }, tl)).toBe(general)
      expect(statusHint({ status: 'stale', reason: 'stale' }, tl)).toBe(tl('sd.stale'))
    }
    expect(statusHint({ status: 'unknown', reason: 'no-git' }, translator('pt').tl)).toContain('Git')
    expect(statusHint({ status: 'unknown', reason: 'no-git' }, translator('en').tl)).toContain('Git')
  })
})
