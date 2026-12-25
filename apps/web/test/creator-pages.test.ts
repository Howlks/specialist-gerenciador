// The creator pages post-build.mjs reads from the export (site/creator-page.md R1).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { creatorPagesOf } from '../scripts/creator-pages.mjs'

const out = mkdtempSync(join(tmpdir(), 'sa-creator-pages-'))
afterAll(() => rmSync(out, { recursive: true, force: true }))

it('one page per creator; the index.html of a first run is not a creator, and no folder gives none', () => {
  expect(creatorPagesOf(out)).toEqual([])
  mkdirSync(join(out, 'creators', 'someone'), { recursive: true })
  for (const file of ['someone.html', 'someone.txt', join('someone', 'index.html'), 'index.html']) writeFileSync(join(out, 'creators', file), '')
  expect(creatorPagesOf(out)).toEqual(['creators/someone'])
})
