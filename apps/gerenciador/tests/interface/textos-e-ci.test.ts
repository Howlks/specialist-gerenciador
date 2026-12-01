/** @vitest-environment jsdom */
// Demonstração: o cenário `atualizacao` oferece uma versão maior que a do app.
// Selo de segurança: diz "analisado", nunca verificado, seguro ou garantido.
import { rotuloValor } from '@specialist-agent/core/filtros-textos'
import { afterEach, describe, expect, test } from 'vitest'
import desktopPkg from '../../package.json'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'

const PROMESSA = /verificad|verifica[çc][ãa]o|verified|verify|seguro|safe|garantid|guarantee/i

describe('selo de segurança', () => {
  test('nenhum texto do selo diz verificado, seguro ou garantido, nos dois idiomas', () => {
    for (const d of [pt, en] as Record<string, unknown>[]) {
      const chaves = Object.keys(d).filter((k) => k.startsWith('seg.') || k === 'disc.sub')
      expect(chaves.length).toBeGreaterThan(10)
      for (const k of chaves) {
        const v = d[k]
        const texto = typeof v === 'function' ? String(v(['a', 'b'], 'x', 'y')) : String(v)
        expect(texto, k).not.toMatch(PROMESSA)
      }
    }
    expect(pt['seg.ok']).toBe('Analisado')
    expect(en['seg.ok']).toBe('Analyzed')
  })

  test('o filtro do selo, no core, diz Analisado e Analyzed', () => {
    expect(rotuloValor('seg', 'ok', 'pt')).toBe('Analisado')
    expect(rotuloValor('seg', 'ok', 'en')).toBe('Analyzed')
  })
})

const partes = (v: string) => v.split(/[.-]/).slice(0, 3).map(Number)
const maior = (a: string, b: string) => {
  const [x, y] = [partes(a), partes(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!
  return false
}

describe('cenário atualizacao da demonstração', () => {
  afterEach(() => window.history.replaceState({}, '', '/'))

  test('a versão pronta é maior que a do app', async () => {
    window.history.replaceState({}, '', '/?cenario=atualizacao')
    const boot = await createDemoApi().boot()
    expect(boot.version).toBe(desktopPkg.version)
    expect(boot.update.status).toBe('ready')
    expect(boot.update.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(maior(boot.update.version!, desktopPkg.version)).toBe(true)
  })
})
