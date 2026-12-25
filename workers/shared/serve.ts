// Serves a Worker of this folder on this computer, for the tests and for local use. Only 127.0.0.1.
import { createServer, type Server } from 'node:http'

/** The most bytes read of a body: more than any Worker here accepts, so the Worker itself refuses it. */
const MAX_READ = 200_000

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
/** A page of another site cannot use the local server (DNS rebinding): only this computer's own addresses. */
export const localOrigin = (origin: string) => LOCAL.test(origin)

/** Port 0 picks a free one. */
export function serve(worker: { fetch: (request: Request) => Promise<Response> }, port: number): Promise<Server> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer) => {
      if (size < MAX_READ) chunks.push(c)
      size += c.length
    })
    req.on('end', () => {
      if (!localOrigin(`http://${req.headers.host ?? ''}`)) {
        res.writeHead(403).end()
        return
      }
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && k !== 'content-length') headers.set(k, v)
      const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks)
      worker
        .fetch(new Request(`http://127.0.0.1${req.url ?? '/'}`, { method: req.method, headers, body }))
        .then(async (r) => {
          const out = Buffer.from(await r.arrayBuffer())
          res.writeHead(r.status, Object.fromEntries(r.headers)).end(out)
        })
        .catch(() => res.writeHead(500).end())
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
