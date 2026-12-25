// The weight of the JavaScript and the CSS of each type of page, on the exported site (site/site-speed.md R6, R7).
// Run the build first (npm run build); `node apps/web/scripts/page-weight.mjs` prints the table.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BUDGET, overBudget, pageWeight } from '../scripts/page-weight.mjs'

const OUT = join(__dirname, '..', 'out')

describe.skipIf(!existsSync(join(OUT, 'index.html')))('page weight of the exported site', () => {
  it('every type of page fits its budget (R6, R7)', () => {
    const catalog = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'catalog', 'catalog.json'), 'utf8'))
    expect(overBudget(OUT, catalog.items.length + catalog.packs.length)).toEqual([])
  })
})

describe('the check', () => {
  const dir = mkdtempSync(join(tmpdir(), 'page-weight-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('counts each file of the page once, leaves the old browsers out and sets the catalog apart (R6)', () => {
    mkdirSync(join(dir, '_next'), { recursive: true })
    writeFileSync(join(dir, '_next/a.js'), 'a')
    writeFileSync(join(dir, '_next/data.js'), 'x={"starThreshold":500}')
    writeFileSync(join(dir, '_next/a.css'), 'a{}')
    writeFileSync(join(dir, 'x.html'), '<link rel="stylesheet" href="/_next/a.css"/><script src="/_next/a.js" async=""></script><script src="/_next/a.js" async=""></script><script src="/_next/data.js" async=""></script><script src="/_next/old.js" noModule=""></script>')
    const w = pageWeight(dir, 'x')
    expect(w.js).toBeGreaterThan(0)
    expect(w.js).toBeLessThan(40)
    expect(w.css).toBeGreaterThan(0)
    expect(w.catalog).toBeGreaterThan(20)
  })

  it('says which page is over, of what, and a page that loads the catalog with no need (R7)', () => {
    for (const page of Object.keys(BUDGET)) {
      mkdirSync(join(dir, page, '..'), { recursive: true })
      writeFileSync(join(dir, page.replaceAll('*', 'one') + '.html'), '<script src="/_next/a.js"></script>')
    }
    expect(overBudget(dir, 200)).toEqual([])
    writeFileSync(join(dir, 'privacy.html'), '<script src="/_next/data.js"></script>')
    expect(overBudget(dir, 200)).toEqual([expect.stringMatching(/^privacy: loads the catalog/)])
    // Random bytes do not compress: 2 MB is over any budget.
    writeFileSync(join(dir, '_next/a.js'), randomBytes(2 ** 21).toString('hex'))
    writeFileSync(join(dir, 'privacy.html'), '')
    expect(overBudget(dir, 200)).toHaveLength(Object.keys(BUDGET).length - 1)
    expect(overBudget(dir, 200)).toContainEqual(expect.stringMatching(/^items\/\*: \d+\.\d KB of js, over the \d+ KB budget$/))
  })
})
