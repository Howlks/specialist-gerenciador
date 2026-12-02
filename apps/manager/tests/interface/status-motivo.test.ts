/** @vitest-environment jsdom */
// The "desconhecido" status explains the reason (no git, no npm, marketplace not updated) in Portuguese and English.
import { describe, expect, test } from 'vitest'
import { statusHint } from '../../src/interface/src/components/StatusPill'
import { translator } from '../../src/interface/src/i18n'

describe('motivo da situação', () => {
  test('cada motivo da verificação tem texto nos dois idiomas; sem motivo conhecido, vale o texto da situação', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl } = translator(lang)
      const geral = tl('sd.desconhecido')
      for (const reason of ['no-git', 'git-failed', 'no-npm', 'npm-failed', 'no-claude', 'marketplace-failed']) {
        const txt = statusHint({ status: 'desconhecido', reason }, tl)
        expect(txt).not.toBe(geral)
        expect(txt).not.toContain('sd.why')
      }
      expect(statusHint({ status: 'desconhecido' }, tl)).toBe(geral)
      expect(statusHint({ status: 'parado', reason: 'stale' }, tl)).toBe(tl('sd.parado'))
    }
    expect(statusHint({ status: 'desconhecido', reason: 'no-git' }, translator('pt').tl)).toContain('Git')
    expect(statusHint({ status: 'desconhecido', reason: 'no-git' }, translator('en').tl)).toContain('Git')
  })
})
