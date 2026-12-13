// Security seal on the site: says "analisado", never verified, safe or guaranteed.
import { describe, expect, it } from 'vitest'
import { SECURITY_LABELS } from '@specialist-agent/core/filters'
import { TEXTS } from '@/lib/i18n/texts'

const PROMISE_WORDS = /verificad|verifica[çc][ãa]o|verified|verify|segur[oa]s?\b|safe|secure|garantid|guarantee/i
// Seal texts and its summary; the findings (security.f.*) and the 8 checks (security.c.*, security.cd.*) are not the seal.
const SEAL = /^security\.(h|b\.\w+|sum\.\w+|when|whenV|reviewed|link|packRisk|setRisk|label\.[\w-]+|labelTip\.[\w-]+)$/

describe('security seal', () => {
  it('no seal text says verified, safe or guaranteed, in either language', () => {
    const seal = Object.entries(TEXTS).filter(([k]) => SEAL.test(k))
    expect(seal.length).toBeGreaterThan(10)
    expect(seal.filter(([, v]) => PROMISE_WORDS.test(v.join(' ')))).toEqual([])
    expect(TEXTS['security.b.ok']).toEqual(['Analisado', 'Analyzed'])
  })

  it('no text of the drawer section or the pack page says seguro, segura, safe or secure, in either language (security-phase-2 R15)', () => {
    const texts = Object.entries(TEXTS).filter(([k]) => /^(security|pp)\./.test(k))
    expect(texts.length).toBeGreaterThan(40)
    expect(texts.filter(([, v]) => /segur[oa]s?\b|safe|secure/i.test(v.join(' '))).map(([k]) => k)).toEqual([])
  })

  it('every label next to the seal has its text and its tooltip in both languages, risco none (security-phase-2 R13, R15)', () => {
    for (const label of SECURITY_LABELS) {
      for (const key of [`security.label.${label}`, `security.labelTip.${label}`]) {
        if (label === 'risco') expect(TEXTS[key], key).toBeUndefined()
        else expect(TEXTS[key]?.every((v) => v.trim().length > 0), key).toBe(true)
      }
    }
    // The summary names the commit, not a version.
    expect(TEXTS['security.whenV']).toEqual(['Analisado em {d}, no commit {v}.', 'Analyzed on {d}, at commit {v}.'])
  })

  it('the README seal points to each project\'s analysis, without promising verification', () => {
    const [pt, en] = TEXTS['seal.r3']!
    expect([pt, en].join(' ')).not.toMatch(PROMISE_WORDS)
    expect(pt).toMatch(/análise de segurança/)
    expect(en).toMatch(/security analysis/)
  })
})
