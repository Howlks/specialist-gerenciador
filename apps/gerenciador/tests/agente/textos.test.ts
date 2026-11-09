// Textos: os dois idiomas têm as mesmas chaves e nada de "em breve" na janela.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { en, pt, translator } from '../../src/interface/src/i18n'

const SOON = /em breve|coming soon/i

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : [p]
  })

test('português e inglês têm as mesmas chaves', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort())
})

test('títulos da mesma gaveta não se repetem em nenhum idioma', () => {
  for (const d of [pt, en]) expect(d['d.powers']).not.toBe(d['d.about'])
})

test('textos com valores montam a frase nos dois idiomas', () => {
  expect(translator('pt').t('inst.sub', 3, 1, 0)).toContain('3')
  expect(translator('en').t('upd.ready', '1.2.0')).toBe('Version 1.2.0 is ready')
  expect(translator('pt').tl('nao.existe')).toBe('nao.existe')
})

test('nenhum "em breve" ou "coming soon" no app', () => {
  for (const v of [...Object.values(pt), ...Object.values(en)]) {
    const text = typeof v === 'function' ? v('x', 'y', 'z') : v
    expect(text).not.toMatch(SOON)
  }
  const src = join(import.meta.dirname, '../../src')
  for (const f of files(src).filter((p) => /\.(tsx?|css|html)$/.test(p))) expect(readFileSync(f, 'utf8'), f).not.toMatch(SOON)
})
