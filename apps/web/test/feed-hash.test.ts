// The export check of the feed hash (operations/data-pipeline.md R7): post-build.mjs stops the build unless the exported
// app.json carries the sha256 of the exported catalog.json bytes.
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { feedHashProblem } from '../scripts/feed-hash.mjs'

const CATALOG = JSON.stringify({ version: 3, items: [] }, null, 1) + '\n'
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex')

const made: string[] = []
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

function out(app: string, catalog: string = CATALOG) {
  const dir = mkdtempSync(join(tmpdir(), 'sa-feed-hash-'))
  made.push(dir)
  writeFileSync(join(dir, 'catalog.json'), catalog)
  writeFileSync(join(dir, 'app.json'), app)
  return dir
}

describe('feedHashProblem', () => {
  it('passes when app.json carries the sha256 of the catalog.json bytes', () => {
    expect(feedHashProblem(out(JSON.stringify({ versao: 1, catalogo: { sha256: sha256(CATALOG) } })))).toBeNull()
  })

  it('names a different hash, a missing one and an app.json that is not JSON', () => {
    expect(feedHashProblem(out(JSON.stringify({ catalogo: { sha256: sha256(CATALOG) } }), CATALOG + ' '))).toMatch(/não é o do catalog\.json exportado/)
    for (const app of [{}, { catalogo: {} }, { catalogo: { sha256: 1 } }, null]) expect(feedHashProblem(out(JSON.stringify(app))), JSON.stringify(app)).toBe('o app.json exportado não traz o sha256 do catálogo')
    expect(feedHashProblem(out('<html>'))).toBe('o app.json exportado não é um JSON válido')
  })
})
