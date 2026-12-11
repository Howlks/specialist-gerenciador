// The downloaded catalog checked against the sha256 in the site feed: core/catalog-validate-download.md R11 and R23.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CatalogError, downloadCatalog, feedUrl, MAX_FEED_BYTES, sha256Hex } from '../src/catalog.ts'

const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')
const hash = createHash('sha256').update(text, 'utf8').digest('hex')
const CAT = 'https://exemplo.com.br/catalog.json'
const FEED = 'https://exemplo.com.br/app.json'

/** A fetch that answers each address with its own response and keeps the addresses asked, in order. */
function site(answers: Record<string, () => Response>) {
  const calls: string[] = []
  const fetchImpl = async (url: string) => {
    calls.push(url)
    const answer = answers[url]
    if (!answer) throw new Error(`no answer for ${url}`)
    return answer()
  }
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch }
}
const json = (body: unknown) => () => new Response(JSON.stringify(body))
const catalog = (body: string = text) => () => new Response(body)

/** The error of a download whose catalog is the real one and whose feed answers with `feed`. */
async function failure(feed: () => Response, answers: Record<string, () => Response> = {}) {
  const s = site({ [CAT]: catalog(), [FEED]: feed, ...answers })
  const error = await downloadCatalog(CAT, { fetchImpl: s.fetchImpl, feedUrl: FEED }).then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(CatalogError)
  return error as CatalogError
}

describe('sha256Hex', () => {
  it('is the sha256 of the UTF-8 bytes of a text, in lowercase hex', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(await sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(await sha256Hex('ação 🚀')).toBe(createHash('sha256').update('ação 🚀', 'utf8').digest('hex'))
    expect(await sha256Hex(text)).toBe(hash)
  })
})

describe('feedUrl', () => {
  it('is app.json next to the catalog site, without a double slash; null without a site', () => {
    expect(feedUrl({ site: 'https://exemplo.com.br/' })).toBe(FEED)
    expect(feedUrl({ site: ' https://exemplo.com.br ' })).toBe(FEED)
    expect(feedUrl({ site: '' })).toBeNull()
    expect(feedUrl({ site: undefined } as never)).toBeNull()
    expect(feedUrl(null)).toBeNull()
  })
})

describe('downloadCatalog with feedUrl (R23)', () => {
  it('keeps the catalog when its sha256 is the one in the feed, asking for the catalog and then the feed', async () => {
    const s = site({ [CAT]: catalog(), [FEED]: json({ versao: 1, catalogo: { sha256: hash } }) })
    const got = await downloadCatalog(CAT, { fetchImpl: s.fetchImpl, feedUrl: FEED })
    expect(got.text).toBe(text)
    expect(got.catalog.itens.length).toBeGreaterThan(0)
    expect(s.calls).toEqual([CAT, FEED])
  })

  it('without feedUrl only the catalog is asked for, as before', async () => {
    const s = site({ [CAT]: catalog() })
    await downloadCatalog(CAT, { fetchImpl: s.fetchImpl })
    expect(s.calls).toEqual([CAT])
  })

  it('a sha256 that is not the catalog text is an error with the code hash, also for one byte more', async () => {
    const other = await failure(json({ catalogo: { sha256: 'a'.repeat(64) } }))
    expect(other.code).toBe('hash')
    expect(other.message).toMatch(/não bate com o sha256 do app\.json do site/)
    const longer = await failure(json({ catalogo: { sha256: hash } }), { [CAT]: catalog(text + ' ') })
    expect(longer.code).toBe('hash')
    expect(longer.message).toMatch(/não bate/)
  })

  it('a feed without the sha256, or with one that is not 64 lowercase hex, is an error with the code hash', async () => {
    for (const feed of [{}, { catalogo: {} }, { catalogo: { sha256: hash.toUpperCase() } }, { catalogo: { sha256: hash.slice(1) } }, { catalogo: { sha256: ` ${hash}` } }, { catalogo: hash }, { sha256: hash }, null, [], 'texto']) {
      const error = await failure(json(feed))
      expect(error.code, JSON.stringify(feed)).toBe('hash')
      expect(error.message, JSON.stringify(feed)).toMatch(/não traz o sha256 do catálogo/)
    }
    const html = await failure(() => new Response('<html>'))
    expect([html.code, html.message.includes('não traz o sha256 do catálogo')]).toEqual(['hash', true])
  })

  it('a feed that does not download is an error with the code hash: server error, redirect to http, too large, no network', async () => {
    const answers: (() => Response)[] = [
      () => new Response('x', { status: 404 }),
      () => new Response(null, { status: 301, headers: { location: 'http://exemplo.com.br/app.json' } }),
      () => new Response('x'.repeat(MAX_FEED_BYTES + 1)),
      () => new Response('{}', { headers: { 'content-length': String(MAX_FEED_BYTES + 1) } }),
      () => {
        throw new Error('offline')
      },
    ]
    for (const feed of answers) {
      const error = await failure(feed)
      expect(error.code).toBe('hash')
      expect(error.message).toMatch(/^não consegui conferir o catálogo com o app\.json do site \(.+\)/)
    }
    expect(MAX_FEED_BYTES).toBe(1024 * 1024)
  })

  it('a feed address that is not https, or empty, is refused before any request to it', async () => {
    for (const feedUrl of ['http://exemplo.com.br/app.json', '']) {
      const s = site({ [CAT]: catalog() })
      const error = await downloadCatalog(CAT, { fetchImpl: s.fetchImpl, feedUrl }).catch((e: unknown) => e)
      expect((error as CatalogError).code, feedUrl).toBe('hash')
      expect(s.calls).toEqual([CAT])
    }
  })

  it('the feed limit is not the catalog limit: a catalog over 1 MB still downloads and is checked', async () => {
    expect(text[0]).toBe('{')
    const big = '{' + ' '.repeat(MAX_FEED_BYTES) + text.slice(1)
    const s = site({ [CAT]: catalog(big), [FEED]: json({ catalogo: { sha256: createHash('sha256').update(big, 'utf8').digest('hex') } }) })
    expect((await downloadCatalog(CAT, { fetchImpl: s.fetchImpl, feedUrl: FEED })).text).toBe(big)
  })

  it('a catalog that already failed does not ask for the feed, and its error has no code', async () => {
    for (const body of ['<html>', JSON.stringify({ ...JSON.parse(text), site: 'https://outro.example' })]) {
      const s = site({ [CAT]: catalog(body), [FEED]: json({ catalogo: { sha256: hash } }) })
      const error = await downloadCatalog(CAT, { fetchImpl: s.fetchImpl, feedUrl: FEED, expectedSite: 'https://exemplo.com.br' }).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(CatalogError)
      expect((error as CatalogError).code).toBeUndefined()
      expect(s.calls).toEqual([CAT])
    }
  })
})
