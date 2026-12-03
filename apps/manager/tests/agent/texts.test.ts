// Texts: both languages have the same keys and no "em breve" in the window.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { CHECKS, FINDING_IDS } from '../../../../scripts/security-rules.mjs'
import { en, pt, translator } from '../../src/interface/src/i18n'

const SOON = /em breve|coming soon/i

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : [p]
  })

test('Portuguese and English have the same keys', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort())
})

test('titles of the same drawer do not repeat in any language', () => {
  for (const d of [pt, en]) expect(d['d.powers']).not.toBe(d['d.about'])
})

test('texts with values build the sentence in both languages', () => {
  expect(translator('pt').t('inst.sub', 3, 1, 0)).toContain('3')
  expect(translator('en').t('upd.ready', '1.2.0')).toBe('Version 1.2.0 is ready')
  expect(translator('pt').tl('nao.existe')).toBe('nao.existe')
})

test('no "em breve" or "coming soon" in the app', () => {
  for (const v of [...Object.values(pt), ...Object.values(en)]) {
    const text = typeof v === 'function' ? v('x', 'y', 'z') : v
    expect(text).not.toMatch(SOON)
  }
  const src = join(import.meta.dirname, '../../src')
  for (const f of files(src).filter((p) => /\.(tsx?|css|html)$/.test(p))) expect(readFileSync(f, 'utf8'), f).not.toMatch(SOON)
})

test('every finding and check the security rules can write has its text in both languages, and no other (catalog-security R16)', () => {
  const keys = (d: Record<string, unknown>, prefix: string) => Object.keys(d).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)).sort()
  for (const d of [pt, en]) {
    expect(keys(d, 'sega.')).toEqual([...(FINDING_IDS as string[])].sort())
    expect(keys(d, 'segc.')).toEqual([...(CHECKS as string[])].sort())
  }
})
