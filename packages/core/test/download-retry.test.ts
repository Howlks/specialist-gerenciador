// The downloads of the core that ask again (docs/specs/core/download-retry.md R6 to R8): a rule file, the catalog with its
// feed and the queries of an analysis, against a real server on this machine.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { CatalogError, MAX_CATALOG_BYTES, checkCatalogFeed, downloadCatalog } from '../src/catalog.ts'
import { finishAnalysis, readCommand } from '../src/node/analyze-outside.ts'
import { downloadRule } from '../src/node/rule-source.ts'
import { MAX_RULE_BYTES } from '../src/node/rules-install.ts'
import type { CatalogItem } from '../src/types.ts'
import { drop, half, hiccupServer, ok, silent, status, type Answer, type HiccupServer } from './hiccup-server.ts'

const sha = (x: string) => createHash('sha256').update(x).digest('hex')
let server: HiccupServer | null = null
const serve = async (answers: Answer[] | Record<string, Answer[]>) => (server = await hiccupServer(answers))
afterEach(async () => {
  await server?.close()
  server = null
})

describe('a rule file', () => {
  const TEXT = '# Tone\n\nShort answers.\n'
  const COMMIT = 'a'.repeat(40)
  const item = { id: 'rule-tone', name: 'Tone', repo: 'owner/rules', kind: 'rule', i: { t: 'rulefile', file: 'rules/tone.md', commit: COMMIT, sha256: sha(TEXT) }, security: { level: 'ok', commit: COMMIT, reading: { coverage: 'full', read: 1 } } } as unknown as CatalogItem
  const rule = async (answers: Answer[], timeout = 5000) => downloadRule(item as Parameters<typeof downloadRule>[0], { fetch: (await serve(answers)).fetch, timeout })

  it.each([
    ['a 503', status(503)],
    ['a dropped connection', drop],
    ['half a file', half(TEXT)],
  ])('%s of one second does not stop the install', async (_, hiccup) => {
    expect((await rule([hiccup, ok(TEXT)])).text).toContain('Short answers.')
    expect(server!.asked).toHaveLength(2)
  })

  it('a server that stays silent is noAnswer, inside the total limit', async () => {
    await expect(rule([silent], 400)).rejects.toMatchObject({ code: 'noAnswer', message: 'timeout' })
    expect(server!.asked.length).toBeLessThanOrEqual(2)
  })

  it('three 503 are noAnswer', async () => {
    await expect(rule([status(503)])).rejects.toMatchObject({ code: 'noAnswer', message: '503' })
    expect(server!.asked).toHaveLength(3)
  })

  it.each([
    ['403', status(403), 'status'],
    ['404', status(404), 'status'],
    ['a redirect', status(302, { location: 'https://example.com/x' }), 'status'],
    ['another text', ok('# Another\n'), 'changed'],
    ['a file over the limit', ok('x'.repeat(MAX_RULE_BYTES + 1)), 'tooBig'],
  ])('%s is final, on the first try and on the next one', async (_, bad, code) => {
    await expect(rule([bad, ok(TEXT)])).rejects.toMatchObject({ code })
    expect(server!.asked).toHaveLength(1)
    await server!.close()
    await expect(rule([status(503), bad, ok(TEXT)])).rejects.toMatchObject({ code })
    expect(server!.asked).toHaveLength(2)
  })
})

describe('the catalog and its feed', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')
  const URL_ = 'https://example.com/catalog.json'
  const feedUrl = 'https://example.com/app.json'
  const feed = ok(JSON.stringify({ catalog: { sha256: sha(text) } }))

  it('a hiccup in each one is asked again, and the hash is still checked', async () => {
    await serve({ '/catalog.json': [status(502), ok(text)], '/app.json': [drop, feed] })
    expect((await downloadCatalog(URL_, { fetchImpl: server!.fetch, feedUrl })).text).toBe(text)
    expect(server!.asked).toEqual([URL_, URL_, feedUrl, feedUrl])
    await server!.close()
    await serve({ '/catalog.json': [status(502), ok(text)], '/app.json': [ok(JSON.stringify({ catalog: { sha256: 'b'.repeat(64) } }))] })
    await expect(downloadCatalog(URL_, { fetchImpl: server!.fetch, feedUrl })).rejects.toMatchObject({ code: 'hash' })
    expect(server!.asked).toHaveLength(3)
  })

  it('each try starts from the first address and checks every redirect', async () => {
    await serve({ '/catalog.json': [status(302, { location: '/new.json' }), status(302, { location: 'http://example.com/new.json' })], '/new.json': [status(503), ok(text)] })
    await expect(downloadCatalog(URL_, { fetchImpl: server!.fetch })).rejects.toThrow('fora do https')
    expect(server!.asked).toEqual([URL_, 'https://example.com/new.json', URL_])
  })

  it('no answer: the message says in both languages that trying again later is enough', async () => {
    await serve([status(503, { 'retry-after': '3600' })])
    for (const [lang, message] of [['pt', 'o servidor não respondeu (503); basta tentar de novo mais tarde'], ['en', 'the server did not answer (503); trying again later is enough']] as const) {
      await expect(downloadCatalog(URL_, { fetchImpl: server!.fetch, lang })).rejects.toMatchObject({ code: 'noAnswer', message })
      const e = await checkCatalogFeed(text, feedUrl, { fetchImpl: server!.fetch, lang }).catch((x: CatalogError) => x)
      expect(e).toMatchObject({ code: 'hash', message: expect.stringContaining(message) })
    }
    expect(server!.asked).toHaveLength(4)
  })

  it.each([
    ['403', status(403)],
    ['404', status(404)],
    ['a file over the limit', ok('x'.repeat(MAX_CATALOG_BYTES + 1))],
    ['a file that is not a catalog', ok('{}')],
  ])('%s is asked once', async (_, bad) => {
    await serve([bad, ok(text)])
    await expect(downloadCatalog(URL_, { fetchImpl: server!.fetch })).rejects.toBeInstanceOf(CatalogError)
    expect(server!.asked).toHaveLength(1)
  })
})

describe('the queries of an analysis', () => {
  const reading = { ...readCommand('npx tool'), repo: 'owner/tool', pacotes: [] }

  it('a hiccup of GitHub does not take the facts away; a 403 is asked once', async () => {
    await serve([status(502), ok(JSON.stringify({ stargazers_count: 7 }))])
    expect((await finishAnalysis(reading, { network: true, fetch: server!.fetch })).facts).toMatchObject({ stars: 7 })
    expect(server!.asked).toHaveLength(2)
    await server!.close()
    await serve([status(403)])
    expect((await finishAnalysis(reading, { network: true, fetch: server!.fetch })).facts).toBeNull()
    expect(server!.asked).toHaveLength(1)
  })
})
