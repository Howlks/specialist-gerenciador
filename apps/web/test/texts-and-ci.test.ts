// Security seal on the site: says "analisado", never verified, safe or guaranteed.
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/lib/i18n/texts'

const PROMISE_WORDS = /verificad|verifica[çc][ãa]o|verified|verify|seguro|safe|garantid|guarantee/i
// Seal texts and its summary; the findings (seg.f.*) and the 8 checks (seg.c.*, seg.cd.*) are not the seal.
const SEAL = /^seg\.(h|b\.\w+|sum\.\w+|when|whenV|revisado|link|packRisk|setRisk)$/

describe('security seal', () => {
  it('no seal text says verified, safe or guaranteed, in either language', () => {
    const seal = Object.entries(TEXTS).filter(([k]) => SEAL.test(k))
    expect(seal.length).toBeGreaterThan(10)
    expect(seal.filter(([, v]) => PROMISE_WORDS.test(v.join(' ')))).toEqual([])
    expect(TEXTS['seg.b.ok']).toEqual(['Analisado', 'Analyzed'])
  })

  it('the README seal points to each project\'s analysis, without promising verification', () => {
    const [pt, en] = TEXTS['selo.r3']!
    expect([pt, en].join(' ')).not.toMatch(PROMISE_WORDS)
    expect(pt).toMatch(/análise de segurança/)
    expect(en).toMatch(/security analysis/)
  })
})
