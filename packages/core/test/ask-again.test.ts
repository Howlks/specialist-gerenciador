// The one helper that asks again (docs/specs/core/download-retry.md R1 to R5), against a real server on this machine.
import { createServer } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { NoAnswerError, RETRY_AFTER_MAX_MS, askAgain, fetchAgain, retryAfterMs, type AskOptions, type Get } from '../src/ask-again.ts'
import { drop, half, hiccupServer, ok, silent, status, type Answer, type HiccupServer } from './hiccup-server.ts'

const URL_ = 'https://example.com/file'
let server: HiccupServer | null = null
afterEach(async () => {
  await server?.close()
  server = null
})

/** One download of the text, with short waits. */
async function text(answers: Answer[], options: Partial<AskOptions> = {}) {
  server = await hiccupServer(answers)
  const attempt = async (get: Get) => {
    const res = await get(URL_)
    if (!res.ok) throw new Error(`answer ${res.status}`)
    return res.text()
  }
  return askAgain(attempt, { fetch: server.fetch, tryMs: 5000, totalMs: 10_000, waits: [5, 10], ...options })
}
const failed = (p: Promise<unknown>) => p.then(() => expect.fail('it did not fail'), (e: unknown) => e as NoAnswerError)

describe('asks again', () => {
  it.each([429, 502, 503, 504])('after a %i, and gives the file of the next try', async (code) => {
    await expect(text([status(code), ok('the file')])).resolves.toBe('the file')
    expect(server!.asked).toHaveLength(2)
  })

  it('after a connection that drops before the answer, and after one that drops in the body, with nothing of it kept', async () => {
    await expect(text([drop, half('AAAAAAAAAA'), ok('the file')])).resolves.toBe('the file')
    expect(server!.asked).toHaveLength(3)
  })

  it('after a server that does not answer in the time of one try', async () => {
    await expect(text([silent, ok('the file')], { tryMs: 300 })).resolves.toBe('the file')
    expect(server!.asked).toHaveLength(2)
  })

  it('at most twice: then it says the server did not answer, with the last answer', async () => {
    const e = await failed(text([status(502), status(504), status(503), ok('too late')]))
    expect(e).toBeInstanceOf(NoAnswerError)
    expect(e).toMatchObject({ message: '503', status: 503 })
    expect(server!.asked).toHaveLength(3)
    await server!.close()
    expect(await failed(text([drop]))).toBeInstanceOf(NoAnswerError)
    await server!.close()
    expect(await failed(text([silent], { tryMs: 100 }))).toMatchObject({ name: 'NoAnswerError', message: 'timeout', status: null })
  })
})

describe('does not ask again', () => {
  it.each([400, 401, 403, 404, 410, 500, 501])('after a %i', async (code) => {
    expect(await failed(text([status(code), ok('the file')]))).toMatchObject({ message: `answer ${code}` })
    expect(server!.asked).toHaveLength(1)
  })

  it('after a check of the caller that fails: a wrong hash, a wrong signature, a file over the limit', async () => {
    server = await hiccupServer([ok('wrong'), ok('the file')])
    const attempt = async (get: Get) => {
      if ((await (await get(URL_)).text()) !== 'the file') throw new Error('wrong hash')
    }
    expect(await failed(askAgain(attempt, { fetch: server.fetch, tryMs: 5000, totalMs: 10_000, waits: [5, 10] }))).toMatchObject({ message: 'wrong hash' })
    expect(server.asked).toHaveLength(1)
  })

  it('after a refused connection: there is no server to have a hiccup', async () => {
    const closed = createServer()
    const port = await new Promise<number>((ready) => closed.listen(0, '127.0.0.1', () => ready((closed.address() as { port: number }).port)))
    await new Promise((done) => closed.close(done))
    let asked = 0
    const refused: Get = (_, init) => (asked++, fetch(`http://127.0.0.1:${port}/`, init))
    const e = await failed(askAgain((get) => get(URL_), { fetch: refused, tryMs: 5000, totalMs: 10_000, waits: [5, 10] }))
    expect(e).not.toBeInstanceOf(NoAnswerError)
    expect(asked).toBe(1)
  })
})

describe('the waits', () => {
  it('Retry-After: seconds or a date; anything else is no wait', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    expect(retryAfterMs('3', now)).toBe(3000)
    expect(retryAfterMs('Fri, 25 Dec 2026 12:00:07 GMT', now)).toBe(7000)
    expect(retryAfterMs('Fri, 25 Dec 2026 11:00:00 GMT', now)).toBe(0)
    for (const x of [null, undefined, '', '-5', '1.5', 'soon']) expect(retryAfterMs(x, now)).toBe(0)
  })

  it('a short Retry-After is respected', async () => {
    const start = performance.now()
    await expect(text([status(503, { 'retry-after': '1' }), ok('the file')])).resolves.toBe('the file')
    expect(performance.now() - start).toBeGreaterThanOrEqual(950)
  })

  it('one over the ceiling ends it at once: the server is not asked before the time it gave', async () => {
    const start = performance.now()
    expect(await failed(text([status(429, { 'retry-after': String(RETRY_AFTER_MAX_MS / 1000 + 1) }), ok('the file')]))).toMatchObject({ status: 429 })
    expect(server!.asked).toHaveLength(1)
    expect(performance.now() - start).toBeLessThan(5000)
  })

  it('the total limit holds, whatever the tries and the waits', async () => {
    const start = performance.now()
    expect(await failed(text([silent], { tryMs: 400, totalMs: 600 }))).toBeInstanceOf(NoAnswerError)
    expect(performance.now() - start).toBeLessThan(3000)
    expect(server!.asked).toHaveLength(2)
    await server!.close()
    // A wait that would not fit is not started.
    expect(await failed(text([status(503)], { totalMs: 1000, waits: [5000] }))).toMatchObject({ status: 503 })
    expect(server!.asked).toHaveLength(1)
  })

  it('who called may give up, in a wait too, and gets its own reason', async () => {
    const stop = new AbortController()
    const waiting = failed(text([status(503)], { signal: stop.signal, totalMs: 60_000, waits: [30_000] }))
    setTimeout(() => stop.abort(new Error('closed the window')), 200)
    expect(await waiting).toMatchObject({ message: 'closed the window' })
    expect(server!.asked).toHaveLength(1)
  })
})

describe('fetchAgain', () => {
  it('is a fetch: it asks again for a hiccup and gives any other answer as it came', async () => {
    server = await hiccupServer({ '/a': [status(502), ok('a')], '/b': [status(404)], '/c': [status(503)] })
    const get = fetchAgain(server.fetch, { waits: [5, 10] })
    expect(await (await get('https://example.com/a')).text()).toBe('a')
    expect((await get('https://example.com/b')).status).toBe(404)
    expect(await failed(get('https://example.com/c'))).toBeInstanceOf(NoAnswerError)
    expect(server.asked.map((u) => new URL(u).pathname)).toEqual(['/a', '/a', '/b', '/c', '/c', '/c'])
  })

  it('keeps the time limit of the reader: no try goes past it', async () => {
    server = await hiccupServer([silent])
    const start = performance.now()
    await failed(fetchAgain(server.fetch)(URL_, { signal: AbortSignal.timeout(300) }))
    expect(performance.now() - start).toBeLessThan(3000)
    expect(server.asked).toHaveLength(1)
  })
})
