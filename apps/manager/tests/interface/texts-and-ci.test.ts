/** @vitest-environment jsdom */
// Demo: the `update` scenario offers a version higher than the app's.
// Security seal: says "analisado", never verified, safe or guaranteed.
import { valueLabel } from '@specialist-agent/core/filter-texts'
import { SEAL_WORDS } from '@specialist-agent/core/seal-texts'
import { afterEach, describe, expect, test } from 'vitest'
import desktopPkg from '../../package.json'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'

const PROMISE_WORDS = /verificad|verifica[çc][ãa]o|verified|verify|seguro|safe|garantid|guarantee/i

describe('security seal', () => {
  test('no seal text says verified, safe or guaranteed, in both languages', () => {
    for (const d of [pt, en] as Record<string, unknown>[]) {
      const keys = Object.keys(d).filter((k) => k.startsWith('security.') || k === 'disc.sub')
      expect(keys.length).toBeGreaterThan(10)
      for (const k of keys) {
        const v = d[k]
        const text = typeof v === 'function' ? String(v(['a', 'b'], 'x', 'y')) : String(v)
        expect(text, k).not.toMatch(PROMISE_WORDS)
      }
    }
    expect(pt['security.ok']).toBe('Analisado')
    expect(en['security.ok']).toBe('Analyzed')
  })

  test('the seals use the words of the site, the newsletter and the terminal', () => {
    for (const [mark, words] of Object.entries(SEAL_WORDS)) {
      const key = (mark === 'not-analyzed' ? 'security.label.not-analyzed' : `security.${mark}`) as 'security.ok'
      expect([pt[key], en[key]], mark).toEqual(words)
    }
  })

  test('the seal filter, in core, says Analisado and Analyzed', () => {
    expect(valueLabel('security', 'ok', 'pt')).toBe('Analisado')
    expect(valueLabel('security', 'ok', 'en')).toBe('Analyzed')
  })
})

const parts = (v: string) => v.split(/[.-]/).slice(0, 3).map(Number)
const largest = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!
  return false
}

describe('demo update scenario', () => {
  afterEach(() => window.history.replaceState({}, '', '/'))

  test('the ready version is higher than the app\'s', async () => {
    window.history.replaceState({}, '', '/?scenario=update')
    const boot = await createDemoApi().boot()
    expect(boot.version).toBe(desktopPkg.version)
    expect(boot.update.status).toBe('ready')
    expect(boot.update.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(largest(boot.update.version!, desktopPkg.version)).toBe(true)
  })
})
