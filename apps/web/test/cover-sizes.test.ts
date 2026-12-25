// The small WebP copies of the pack covers (docs/specs/site/pack-cover.md R9).
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { makeCoverSizes, WIDTHS } from '../scripts/cover-sizes.mjs'
import { COVER_WIDTHS } from '@/lib/seo'

const dir = mkdtempSync(join(tmpdir(), 'sa-covers-'))
const [from, to] = [join(dir, 'covers'), join(dir, 'cover-sizes')]
afterAll(() => rmSync(dir, { recursive: true, force: true }))

it('makes one WebP per width, lighter than the PNG; a second run makes none; a cover that left loses its copies', async () => {
  expect(WIDTHS).toEqual([...COVER_WIDTHS])
  mkdirSync(from)
  const source = join(__dirname, '..', 'public', 'covers', 'agencia.png')
  copyFileSync(source, join(from, 'agencia.png'))
  expect(await makeCoverSizes(from, to)).toBe(3)
  expect(readdirSync(to).sort()).toEqual(['agencia-1200.webp', 'agencia-400.webp', 'agencia-800.webp'])
  for (const f of readdirSync(to)) {
    const bytes = readFileSync(join(to, f))
    expect([bytes.toString('latin1', 0, 4), bytes.toString('latin1', 8, 12)]).toEqual(['RIFF', 'WEBP'])
    expect(bytes.length).toBeLessThan(statSync(source).size)
  }
  expect(await makeCoverSizes(from, to)).toBe(0)
  rmSync(join(from, 'agencia.png'))
  expect(await makeCoverSizes(from, to)).toBe(0)
  expect(readdirSync(to)).toEqual([])
})
