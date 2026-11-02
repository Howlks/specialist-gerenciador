// Ponte com o site: um servidor pequeno em 127.0.0.1 que só responde ao site oficial.
// O site pergunta o que está instalado e pode pedir um plano; o app sempre pede confirmação antes de instalar.
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http'

export const ALLOWED_ORIGINS = ['https://specialistagent.com.br', 'https://www.specialistagent.com.br', 'http://localhost:4321', 'http://127.0.0.1:4321']
export const PORTS = [47821, 47822, 47823, 47824]
const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const MAX_BODY = 64 * 1024

function send(res: ServerResponse, code: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers })
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Error('grande demais'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Valida o pedido do site: lista de ids conhecidos, sem repetição, no máximo 60. */
export function parsePlanRequest(text: string, knownIds: Set<string> | null): { ids: string[]; origem: string } | null {
  let data: { ids?: unknown; origem?: unknown }
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!data || !Array.isArray(data.ids)) return null
  const ids = [...new Set(data.ids.filter((x): x is string => typeof x === 'string' && ID_RE.test(x) && (!knownIds || knownIds.has(x))))].slice(0, 60)
  return ids.length ? { ids, origem: typeof data.origem === 'string' ? data.origem.slice(0, 20) : 'site' } : null
}

interface BridgeOptions {
  getInfo: () => unknown
  getState: () => unknown
  onPlan: (ids: string[], meta: { origin: string; from: string }) => void
  knownIds?: () => Set<string> | null
  origins?: string[]
  ports?: number[]
}

export type Bridge = ReturnType<typeof createBridge>

export function createBridge({ getInfo, getState, onPlan, knownIds = () => null, origins = ALLOWED_ORIGINS, ports = PORTS }: BridgeOptions) {
  let server: Server | null = null
  let port: number | null = null

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const host = String(req.headers.host || '').toLowerCase()
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return send(res, 421, { erro: 'host' })
    const origin = req.headers.origin
    if (!origin || !origins.includes(origin)) return send(res, 403, { erro: 'origem' })
    const cors = {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '600',
      'Cache-Control': 'no-store',
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors)
      return res.end()
    }
    const path = new URL(req.url || '/', `http://127.0.0.1:${port}`).pathname
    if (req.method === 'GET' && path === '/v1/ping') return send(res, 200, getInfo(), cors)
    if (req.method === 'GET' && path === '/v1/state') return send(res, 200, getState(), cors)
    if (req.method === 'POST' && path === '/v1/plan') {
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(res, 415, { erro: 'tipo' }, cors)
      let body: string
      try {
        body = await readBody(req)
      } catch {
        return send(res, 413, { erro: 'tamanho' }, cors)
      }
      const plan = parsePlanRequest(body, knownIds())
      if (!plan) return send(res, 400, { erro: 'pedido' }, cors)
      onPlan(plan.ids, { origin, from: plan.origem })
      return send(res, 200, { ok: true }, cors)
    }
    return send(res, 404, { erro: 'rota' }, cors)
  }

  const listen = (p: number) =>
    new Promise<Server>((resolve, reject) => {
      const s = http.createServer((req, res) => {
        handle(req, res).catch(() => {
          try {
            send(res, 500, { erro: 'interno' })
          } catch {
            // resposta já enviada
          }
        })
      })
      s.once('error', reject)
      s.listen(p, '127.0.0.1', () => resolve(s))
    })

  async function start() {
    if (server) return port
    for (const p of ports) {
      try {
        port = p
        server = await listen(p)
        server.headersTimeout = 10000
        server.requestTimeout = 15000
        return p
      } catch {
        server = null
        port = null
      }
    }
    return null
  }

  function stop() {
    if (!server) return
    server.close()
    server = null
    port = null
  }

  return {
    start,
    stop,
    get port() {
      return port
    },
  }
}
