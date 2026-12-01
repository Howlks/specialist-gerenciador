// Selo de segurança no site: diz "analisado", nunca verificado, seguro ou garantido.
import { describe, expect, it } from 'vitest'
import { TEXTOS } from '@/lib/i18n/textos'

const PROMESSA = /verificad|verifica[çc][ãa]o|verified|verify|seguro|safe|garantid|guarantee/i
// Textos do selo e do resumo dele; os achados (seg.f.*) e as 8 checagens (seg.c.*, seg.cd.*) não são o selo.
const SELO = /^seg\.(h|b\.\w+|sum\.\w+|when|whenV|revisado|link|packRisk|setRisk)$/

describe('selo de segurança', () => {
  it('nenhum texto do selo diz verificado, seguro ou garantido, nos dois idiomas', () => {
    const selo = Object.entries(TEXTOS).filter(([k]) => SELO.test(k))
    expect(selo.length).toBeGreaterThan(10)
    expect(selo.filter(([, v]) => PROMESSA.test(v.join(' ')))).toEqual([])
    expect(TEXTOS['seg.b.ok']).toEqual(['Analisado', 'Analyzed'])
  })

  it('o selo de README aponta para a análise de cada projeto, sem prometer verificação', () => {
    const [pt, en] = TEXTOS['selo.r3']!
    expect([pt, en].join(' ')).not.toMatch(PROMESSA)
    expect(pt).toMatch(/análise de segurança/)
    expect(en).toMatch(/security analysis/)
  })
})
