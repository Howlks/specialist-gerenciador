/** @vitest-environment jsdom */
// Demonstração: o cenário `atualizacao` oferece uma versão maior que a do app.
import { afterEach, describe, expect, test } from 'vitest'
import desktopPkg from '../../package.json'
import { createDemoApi } from '../../src/interface/src/api/demo'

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
