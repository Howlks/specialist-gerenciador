// The only way out of a sandbox with a network list: a proxy in the launcher, reached by a socket file, that opens a
// connection only to the hosts and ports of the list (`core/sandboxed-connector.md` R19).
import { lookup } from 'node:dns/promises'
import { chmodSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http'
import { BlockList, connect, isIP, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'
import { LOOPBACK, allowsDestination, hostName } from '@specialist-agent/core/sandbox'
import { INSIDE } from '@specialist-agent/core/node/sandbox-linux'

const PRIVATE = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) PRIVATE.addSubnet(net, bits, 'ipv4')
// Inside 2000::/3: Teredo, documentation and 6to4, which carry an IPv4 address.
for (const [net, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) PRIVATE.addSubnet(net, bits, 'ipv6')
const GLOBAL6 = new BlockList()
GLOBAL6.addSubnet('2000::', 3, 'ipv6')

/** An address of the internet: not this computer, not the local network, not one that carries an IPv4 address. */
export const isPublic = (ip: string): boolean => (isIP(ip) === 4 ? !PRIVATE.check(ip, 'ipv4') : isIP(ip) === 6 ? GLOBAL6.check(ip, 'ipv6') && !PRIVATE.check(ip, 'ipv6') : false)

export type Resolve = (host: string) => Promise<string[]>
const systemResolve: Resolve = async (host) => (await lookup(host, { all: true })).map((a) => a.address)

export interface Proxy {
  /** Bound read-only in the sandbox: it has only the socket. */
  dir: string
  close: () => void
}

/** The host of an `http://` address, as written when it is loopback: `URL` turns `127.1`, `2130706433` and `0x7f.1` into 127.0.0.1. */
export function writtenHost(url: string): string {
  const host = new URL(url).hostname
  return LOOPBACK.has(host) && /^http:\/\/([^/?#:[]+|\[[^\]]*\])(?::\d+)?(?:[/?#]|$)/i.exec(url)?.[1] !== host ? '' : host
}

/** `log` gets each refused host once. Nothing is written to disk. */
export async function startProxy(list: readonly string[], log: (host: string) => void, resolve: Resolve = systemResolve): Promise<Proxy> {
  const dir = mkdtempSync(join(tmpdir(), 'sa-proxy-'))
  const told = new Set<string>()
  const refuse = (host: string, port: number) => {
    const shown = `${LOOPBACK.has(host) ? host : (hostName(host) ?? '?')}:${port}`
    // The program chooses these names: the count stops it from filling the log.
    if (told.has(shown) || told.size >= 50) return
    told.add(shown)
    log(shown)
  }
  /** The addresses to try. The connection goes to one of them, never to the name again: the answer could change in between. */
  const addresses = async (host: string, port: number): Promise<string[]> => {
    const name = hostName(host)
    const loopback = LOOPBACK.get(host)
    if ((!name && !loopback) || !allowsDestination(list, host, port)) {
      refuse(host, port)
      return []
    }
    if (loopback) return [loopback]
    if (!name) return []
    if (name === 'localhost') return ['127.0.0.1', '::1']
    const found = await resolve(name).catch(() => [])
    const open = found.filter(isPublic)
    if (found.length && !open.length) refuse(name, port)
    return open
  }
  const open = async (ips: string[], port: number): Promise<Socket | null> => {
    for (const host of ips) {
      const s = connect({ host, port })
      const ok = await new Promise<boolean>((done) => {
        s.once('connect', () => done(true)).once('error', () => done(false)).setTimeout(15_000, () => done(false))
      })
      if (ok) return s.setTimeout(0)
      s.destroy()
    }
    return null
  }

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const no = (status: number) => void (res.headersSent ? res.destroy() : res.writeHead(status, { connection: 'close' }).end())
    void (async () => {
      const url = /^http:\/\//i.test(req.url ?? '') && URL.canParse(req.url!) ? new URL(req.url!) : null
      if (!url) return no(400)
      const port = Number(url.port || 80)
      const ips = await addresses(writtenHost(req.url!), port)
      if (!ips.length) return no(403)
      const socket = await open(ips, port)
      if (!socket) return no(502)
      const headers = { ...req.headers, host: url.host, connection: 'close' }
      for (const h of ['proxy-connection', 'proxy-authorization']) delete (headers as Record<string, unknown>)[h]
      const out = request({ createConnection: () => socket, method: req.method, path: url.pathname + url.search, headers, setHost: false }, (back) => {
        res.writeHead(back.statusCode ?? 502, back.headers)
        back.pipe(res)
      })
      out.on('error', () => no(502))
      res.on('close', () => socket.destroy())
      req.pipe(out)
    })().catch(() => no(502))
  })
  server.on('connect', (req: IncomingMessage, client: Duplex, head: Buffer) => {
    client.on('error', () => client.destroy())
    const no = (line: string) => void client.end(`HTTP/1.1 ${line}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    void (async () => {
      const m = /^([^:/\s]+|\[::1\]):(\d{1,5})$/.exec(req.url ?? '')
      if (!m) return no('400 Bad Request')
      const ips = await addresses(m[1]!, Number(m[2]))
      if (!ips.length) return no('403 Forbidden')
      const socket = await open(ips, Number(m[2]))
      if (!socket) return no('502 Bad Gateway')
      socket.on('error', () => client.destroy())
      client.on('close', () => socket.destroy())
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length) socket.write(head)
      socket.pipe(client)
      client.pipe(socket)
    })().catch(() => client.destroy())
  })
  server.on('clientError', (_err, socket) => socket.destroy())
  const path = join(dir, 'socket')
  await new Promise<void>((done, failed) => server.once('error', failed).listen(path, done))
  chmodSync(path, 0o600)
  return {
    dir,
    close: () => {
      server.close()
      server.closeAllConnections()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

/**
 * Runs inside the sandbox, before the program: its own `127.0.0.1` is the only network there, so this takes the program's
 * connections and hands them to the socket. Skipping it reaches the same proxy, with the same list.
 */
export const BRIDGE = `
const net = require('net'), { spawn } = require('child_process'), os = require('os')
const server = net.createServer({ allowHalfOpen: true }, (c) => {
  const u = net.connect({ path: '${INSIDE.proxySocket}', allowHalfOpen: true })
  c.pipe(u); u.pipe(c)
  c.on('error', () => u.destroy()); u.on('error', () => c.destroy()); c.on('close', () => u.destroy())
})
server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port, env = { ...process.env, NO_PROXY: '', no_proxy: '', NODE_USE_ENV_PROXY: '1' }
  for (const n of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) env[n] = env[n.toLowerCase()] = url
  const [file, ...args] = process.argv.slice(1), p = spawn(file, args, { stdio: 'inherit', env })
  p.on('error', (e) => { console.error(e.message); process.exit(127) })
  p.on('exit', (code, sig) => process.exit(code ?? 128 + os.constants.signals[sig]))
})
`
