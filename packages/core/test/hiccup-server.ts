// A real server on this machine that gives scripted answers, one per request, for the tests of the downloads that ask again
// (docs/specs/core/download-retry.md). The last answer repeats.
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

/** Taken now: a test may replace the global one. */
const realFetch = fetch

export type Answer = (res: ServerResponse) => void

export const ok =
  (body: string | Uint8Array): Answer =>
  (res) =>
    void res.writeHead(200, { 'content-length': Buffer.byteLength(body) }).end(body)
export const status =
  (code: number, headers: Record<string, string> = {}): Answer =>
  (res) =>
    void res.writeHead(code, headers).end('not the file')
/** The connection drops before any answer. */
export const drop: Answer = (res) => void res.destroy()
/** The connection drops in the middle of the body. */
export const half =
  (body: string | Uint8Array): Answer =>
  (res) => {
    res.writeHead(200, { 'content-length': Buffer.byteLength(body) })
    res.write(Buffer.from(body).subarray(0, Math.ceil(Buffer.byteLength(body) / 2)), () => setTimeout(() => res.destroy(), 20))
  }
/** Never answers. */
export const silent: Answer = () => undefined

export interface HiccupServer {
  /** A `fetch` that takes any address to this server, with its path: the downloads only accept https addresses. */
  fetch: typeof fetch
  /** The addresses asked for through `fetch`, in order. */
  asked: string[]
  /** The address of the server, for another program, and the paths it got from anybody. */
  base: string
  hits: string[]
  close: () => Promise<void>
}

/** `answers`: one list for every address, or one list per path. */
export async function hiccupServer(answers: Answer[] | Record<string, Answer[]>): Promise<HiccupServer> {
  const asked: string[] = []
  const given = new Map<string, number>()
  const byPath = new Map(Object.entries(Array.isArray(answers) ? {} : answers))
  const hits: string[] = []
  const server = createServer((req, res) => {
    hits.push(req.url!)
    const key = Array.isArray(answers) ? '' : req.url!
    const list = Array.isArray(answers) ? answers : (byPath.get(key) ?? [status(404)])
    const n = given.get(key) ?? 0
    given.set(key, n + 1)
    list[Math.min(n, list.length - 1)]!(res)
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const get = async (url: string, init?: RequestInit) => {
    asked.push(url)
    const { pathname } = new URL(url)
    const res = await realFetch(base + pathname, init)
    // Without the address of this server, which is not https.
    return new Response(res.body, { status: res.status, headers: res.headers })
  }
  return {
    fetch: get as typeof fetch,
    asked,
    base,
    hits,
    close: () =>
      new Promise((done) => {
        server.close(() => done())
        server.closeAllConnections()
      }),
  }
}
