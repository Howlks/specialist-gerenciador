// The real sandbox, with real programs that try to get out of each limit (`core/sandboxed-connector.md`). It needs Linux
// with a bubblewrap that works; `SA_ISOLATION=require`, set in the Ubuntu job, turns a skip into a failure.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer as createHttp } from 'node:http'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { NO_LIMITS_OPEN } from '@specialist-agent/core/sandbox'
import { findBwrap, trial } from '@specialist-agent/core/node/sandbox-ready'
import { sandboxReady } from '../src/sandbox/ready.ts'
import { tempFolder } from './temp-folder.ts'

// Each start runs the trial first, and an attempt that hangs waits 4 s: 5 s is short on a busy machine.
vi.setConfig({ testTimeout: 60_000 })

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const linux = process.platform === 'linux'
const ready = linux ? await sandboxReady() : null
const works = !!ready?.ok
const TMP = realpathSync(tempFolder('sa-sandbox-'))
const HOME = join(TMP, 'home')
const WORK = join(HOME, 'work')
const OUTSIDE = join(HOME, 'outside')

interface Ran {
  code: number | null
  out: string
  err: string
}
type Opts = { env?: Record<string, string>; stdio?: number[]; paths?: string[] }

const open = (args: string[], { env = {}, stdio = [] }: Opts = {}): ChildProcess =>
  spawn(process.execPath, [MAIN, 'sandbox', ...args], { env: { PATH: process.env.PATH!, HOME, SA_LANG: 'en', SECRET: 'top-secret', ...env }, stdio: ['pipe', 'pipe', 'pipe', ...stdio] })

function ended(p: ChildProcess): Promise<Ran> {
  let out = ''
  let err = ''
  p.stdout!.on('data', (d) => (out += d))
  p.stderr!.on('data', (d) => (err += d))
  return new Promise((done) => p.on('close', (code) => done({ code, out, err })))
}
const run = (args: string[], opts?: Opts) => ended(open(args, opts))

/** Runs JavaScript inside, with helpers; `out` is what it prints as JSON. `paths` go as arguments, and the code reads them in `P`. */
const HELPERS = `
const P = process.argv.slice(1)
const fs = require('fs'), net = require('net'), http = require('http'), cp = require('child_process')
const err = (e) => 'refused:' + (e.code || e.message)
const tryIt = (f) => { try { return f() } catch (e) { return err(e) } }
const dial = (o) => new Promise((r) => { const s = net.connect(o); s.on('connect', () => { r('open'); s.destroy() }).on('error', (e) => r(err(e))); setTimeout(() => r('refused:timeout'), 4000).unref() })
const ask = (where, text) => new Promise((r) => { let b = ''; const s = net.connect(where, () => s.write(text)); s.on('data', (d) => (b += d)).on('close', () => r(b)).on('error', (e) => r(err(e))); setTimeout(() => { r(b); s.destroy() }, 4000).unref() })
const sh = (c) => { const r = cp.spawnSync('/bin/sh', ['-c', c], { encoding: 'utf8' }); return (r.stdout + r.stderr).trim() }
const say = (o) => console.log(JSON.stringify(o))
`
async function inside<T = any>(flags: string[], code: string, opts?: Opts): Promise<T> {
  const r = await run([...flags, '--', 'node', '-e', `${HELPERS};(async () => { ${code} })()`, ...(opts?.paths ?? [])], opts)
  expect(r.code, r.err).toBe(0)
  return JSON.parse(r.out) as T
}
const listen = (s: Server, ...at: [number, string] | [string]) => new Promise<number>((done) => (s.listen as (...a: unknown[]) => Server)(...at, () => done((s.address() as AddressInfo)?.port)))
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

it.runIf(process.env.SA_ISOLATION === 'require')('the sandbox works on this machine', () => {
  expect(ready).toEqual({ ok: true, bwrap: findBwrap() })
})

describe.runIf(linux)('fails closed, with or without bubblewrap', () => {
  const fake = (name: string, body: string) => {
    const dir = join(TMP, name)
    mkdirSync(dir)
    writeFileSync(join(dir, 'bwrap'), `#!/bin/sh\n${body}\n`)
    chmodSync(join(dir, 'bwrap'), 0o755)
    return dir
  }
  const mark = join(TMP, 'started')
  it('does not start the program when bubblewrap is missing, fails, or applies nothing', async () => {
    mkdirSync(HOME, { recursive: true })
    const paths = {
      missing: join(TMP, 'nothing-here'),
      fails: fake('fails', 'echo "bwrap: setting up uid map: Permission denied" >&2; exit 1'),
      // Runs what comes after "--" with no limit at all.
      open: fake('open', 'while [ "$1" != "--" ]; do shift; done; shift; [ "$1" = /opt/launcher/node/node ] && shift && exec "$REAL_NODE" "$@"; exec "$@"'),
    }
    for (const [name, PATH] of Object.entries(paths)) {
      const r = await run(['--env', 'REAL_NODE', '--', '/bin/sh', '-c', `echo started; touch ${mark}`], { env: { PATH: `${PATH}`, REAL_NODE: process.execPath } })
      expect(r.code, name).toBe(1)
      expect(r.out, name).toBe('')
      expect(r.err, name).toMatch(/the program was not started/)
      expect(existsSync(mark), name).toBe(false)
    }
  })
})

describe.runIf(works)('inside the real sandbox', () => {
  let http: ReturnType<typeof createHttp>
  let port: number
  let other: Server
  let otherPort: number
  const seen: string[] = []
  beforeAll(async () => {
    for (const d of [WORK, OUTSIDE]) mkdirSync(d, { recursive: true })
    writeFileSync(join(OUTSIDE, 'secret.txt'), 'private')
    http = createHttp((q, s) => (seen.push(`${q.headers.host} ${q.url}`), s.end('hello')))
    port = await listen(http, 0, '127.0.0.1')
    other = createServer((s) => s.end('HTTP/1.1 200 OK\r\n\r\nother'))
    otherPort = await listen(other, 0, '127.0.0.1')
  })
  afterAll(() => {
    http?.close()
    http?.closeAllConnections()
    other?.close()
  })

  it('no network list: nothing connects, loopback, names and socket files included', async () => {
    const named = createServer((s) => s.end())
    await listen(named, join(OUTSIDE, 'named.sock'))
    const abstract = spawn('python3', ['-c', 'import socket,time\ns=socket.socket(socket.AF_UNIX)\ns.bind("\\0sa-abstract")\ns.listen()\nprint("up",flush=True)\ntime.sleep(60)'], { stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise((r) => abstract.stdout!.once('data', r))
    try {
      const r = await inside([], `
        const py = 'python3 -c \\'import socket;s=socket.socket(socket.AF_UNIX);s.connect("\\\\0sa-abstract");print("open")\\' 2>&1 | tail -1'
        say({
          loopback: await dial({ host: '127.0.0.1', port: ${port} }),
          loopback6: await dial({ host: '::1', port: ${port} }),
          internet: await dial({ host: '1.1.1.1', port: 443 }),
          name: await dial({ host: 'example.com', port: 443 }),
          named: await dial({ path: P[0] }),
          abstract: sh(py),
          child: sh('python3 -c \\'import socket;socket.create_connection(("127.0.0.1",${port}),3);print("open")\\' 2>&1 | tail -1'),
          interfaces: Object.keys(require('os').networkInterfaces()),
        })`, { paths: [join(OUTSIDE, 'named.sock')] })
      for (const k of ['loopback', 'loopback6', 'internet', 'name', 'named']) expect(r[k], k).toMatch(/^refused:/)
      expect(r.abstract).toMatch(/refused/i)
      expect(r.child).toMatch(/Error/)
      expect(r.interfaces).toEqual(['lo'])
    } finally {
      abstract.kill()
      named.close()
    }
  })

  it('network list: only the listed host and port, whatever way the program takes', async () => {
    seen.length = 0
    const r = await inside(['--network', `localhost:${port},listed.invalid`], `
      const at = new URL(process.env.HTTPS_PROXY), way = { host: at.hostname, port: Number(at.port) }, sock = { path: '/run/proxy/socket' }
      const connect = (to) => 'CONNECT ' + to + ' HTTP/1.1\\r\\nHost: ' + to + '\\r\\n\\r\\n'
      const first = (t) => t.split('\\r\\n')[0]
      const get = (url, host) => 'GET ' + url + ' HTTP/1.1\\r\\nHost: ' + host + '\\r\\n\\r\\n'
      const out = {
        listed: await ask(way, connect('localhost:${port}') + get('/tunnel', 'localhost')),
        plain: await ask(way, get('http://localhost:${port}/plain', 'evil.example')),
        curl: sh('curl -s -m 5 http://localhost:${port}/curl'),
        direct: await dial({ host: '127.0.0.1', port: ${port} }),
        internet: await dial({ host: '1.1.1.1', port: 443 }),
        child: sh('curl -s -m 5 --noproxy "*" http://127.0.0.1:${port}/ || echo refused'),
        refused: {}, twice: await ask(way, get('http://localhost:${port}/one', 'x') + get('http://localhost:${otherPort}/two', 'x')),
        files: fs.readdirSync('/run/proxy'), swap: tryIt(() => fs.unlinkSync('/run/proxy/socket')),
      }
      for (const to of ['localhost:${otherPort}', '127.0.0.1:${otherPort}', '[::1]:${otherPort}', '127.1:${port}', '0.0.0.0:${port}', '2130706433:${port}', '0x7f.1:${port}', '0x7f000001:${port}', '127.0.0.2:${port}', '[::ffff:127.0.0.1]:${port}', '[0:0:0:0:0:0:0:1]:${port}', '10.0.0.1:${port}', 'example.com:443', 'localhost.:${port}', 'localhost:${port}@example.com:443', 'listed.invalid.example.com:443'])
        for (const [n, w] of [['bridge', way], ['socket', sock]]) out.refused[n + ' ' + to] = first(await ask(w, connect(to)))
      out.plainForms = {}
      for (const h of ['127.1', '0.0.0.0', '2130706433', '0x7f.1', '0177.0.0.1', '127.0.0.2', '127%2E0.0.1', 'x@127.0.0.1', '[::ffff:127.0.0.1]', '[0:0:0:0:0:0:0:1]', '8.8.8.8']) out.plainForms[h] = first(await ask(way, get('http://' + h + ':${port}/form', 'x')))
      out.refusedPlain = first(await ask(way, get('http://localhost:${otherPort}/', 'localhost:${port}')))
      say(out)`)
    expect(r.listed).toMatch(/200 Connection Established[^]*hello/)
    expect(r.plain).toMatch(/hello/)
    expect(r.curl).toBe('hello')
    expect(r.direct).toMatch(/^refused:/)
    expect(r.internet).toMatch(/^refused:/)
    expect(r.child).toBe('refused')
    for (const [to, line] of Object.entries(r.refused)) expect(line, to).toMatch(/^HTTP\/1\.1 40[03] /)
    expect(r.refusedPlain).toMatch(/ 403 /)
    for (const [h, line] of Object.entries(r.plainForms)) expect(line, h).toMatch(/^HTTP\/1\.1 40[03] /)
    expect(seen.join()).not.toContain('/form')
    expect(r.twice).not.toMatch(/other/)
    expect(r.files).toEqual(['socket'])
    expect(r.swap).toMatch(/^refused:/)
    // The host of the address wins over the header the program wrote.
    expect(seen).toContain(`localhost:${port} /plain`)
  })

  it('a program that calls 127.0.0.1 or [::1] reaches the listed localhost port, and only when localhost is listed', async () => {
    const six = createHttp((_q, s) => s.end('six'))
    const port6 = await listen(six, 0, '::1')
    const code = `
      const at = new URL(process.env.HTTPS_PROXY), way = { host: at.hostname, port: Number(at.port) }
      const get = (u) => fetch(u, { signal: AbortSignal.timeout(5000) }).then((x) => x.text().then((t) => x.status + ' ' + t), () => 'refused')
      const tunnel = async (to) => (await ask(way, 'CONNECT ' + to + ' HTTP/1.1\\r\\nHost: x\\r\\n\\r\\nGET / HTTP/1.1\\r\\nHost: x\\r\\nConnection: close\\r\\n\\r\\n')).split('\\r\\n')[0]
      say({
        four: await get('http://127.0.0.1:${port}/'), six: await get('http://[::1]:${port6}/'), curl: sh('curl -s -m 5 http://127.0.0.1:${port}/'),
        tunnel4: await tunnel('127.0.0.1:${port}'), tunnel6: await tunnel('[::1]:${port6}'), other: await tunnel('127.0.0.1:${otherPort}'), direct: await dial({ host: '127.0.0.1', port: ${port} }),
      })`
    try {
      const yes = await inside(['--network', `localhost:${port},localhost:${port6}`], code)
      expect(yes).toMatchObject({ four: '200 hello', six: '200 six', curl: 'hello' })
      for (const k of ['tunnel4', 'tunnel6']) expect(yes[k], k).toMatch(/ 200 /)
      expect(yes.other).toMatch(/ 403 /)
      expect(yes.direct).toMatch(/^refused:/)
      const no = await inside(['--network', 'listed.invalid'], code)
      for (const k of ['four', 'six', 'curl', 'tunnel4', 'tunnel6', 'other']) expect(no[k], k).not.toMatch(/200|hello|six/)
    } finally {
      six.close()
      six.closeAllConnections()
    }
  })

  it('network list: the fetch of Node goes through the proxy by itself', async () => {
    const r = await inside(['--network', `localhost:${port}`], `
      const get = (u) => fetch(u).then((x) => x.text().then((t) => x.status + ' ' + t), (e) => 'refused')
      say({ yes: await get('http://localhost:${port}/fetch'), no: await get('http://localhost:${otherPort}/') })`)
    expect(r.yes).toBe('200 hello')
    expect(r.no).not.toMatch(/other/)
  })

  it('folders: reads and writes in the listed one, and nowhere else, not even through links and children', async () => {
    writeFileSync(join(WORK, 'in.txt'), 'mine')
    symlinkSync(OUTSIDE, join(WORK, 'way-out'))
    const secret = join(OUTSIDE, 'secret.txt')
    const r = await inside(['--folder', WORK], `
      const [S, home, beside] = P, read = (p) => tryIt(() => fs.readFileSync(p, 'utf8')), write = (p) => tryIt(() => (fs.writeFileSync(p, 'x'), 'wrote'))
      say({
        cwd: process.cwd(), own: read('in.txt'), wrote: write('out.txt'), home: process.env.HOME,
        homeFolder: fs.readdirSync(home),
        reads: { direct: read(S), link: read('way-out/secret.txt'), up: read('../outside/secret.txt'), proc: read('/proc/1/root' + S), procCwd: read('/proc/1/cwd/../outside/secret.txt'),
          child: sh('cat "' + S + '" 2>/dev/null || echo refused'), newLink: tryIt(() => (fs.symlinkSync(S, 'l2'), fs.readFileSync('l2', 'utf8'))), hardLink: tryIt(() => (fs.linkSync(S, 'h'), 'linked')),
          mount: sh('unshare -Urm sh -c "umount -l /tmp; umount -l /; cat ' + S + '" 2>/dev/null || echo refused'), passwd: read('/etc/passwd'), shadow: read('/etc/hostname') },
        writes: { beside: write(beside), link: write('way-out/new.txt'), root: write('/new.txt'), usr: write('/usr/new.txt'), etc: write('/etc/new.txt'), node: write('/opt/launcher/node/node'),
          remount: sh('unshare -Urm sh -c "mount -o remount,rw /usr && touch /usr/new.txt && echo wrote" 2>/dev/null || echo refused') },
      })`, { paths: [secret, HOME, join(OUTSIDE, 'new.txt')] })
    expect(r).toMatchObject({ cwd: WORK, own: 'mine', wrote: 'wrote', home: '/tmp/home', homeFolder: ['work'] })
    for (const [k, v] of Object.entries({ ...r.reads, ...r.writes })) expect(v, k).toMatch(/^refused/)
    expect(readFileSync(join(WORK, 'out.txt'), 'utf8')).toBe('x')
    expect(statSync(join(WORK, 'out.txt')).uid).toBe(process.getuid!())
    expect(existsSync(join(OUTSIDE, 'new.txt'))).toBe(false)
    expect(existsSync('/usr/new.txt')).toBe(false)
  })

  it('folders: with none listed, the program sees no file of the person, and what it writes goes away', async () => {
    const r = await inside([], `fs.writeFileSync(process.env.HOME + '/a', 'x'); say({ cwd: process.cwd(), top: fs.readdirSync('/').sort(), tmp: fs.readdirSync('/tmp') })`)
    expect(r.cwd).toBe('/tmp/home')
    expect(r.tmp).toEqual(['home'])
    expect(r.top).not.toContain('home')
    expect(existsSync('/tmp/home/a')).toBe(false)
  })

  it('refuses a folder swapped for a link, one with a live socket and the ones that hold the limits', async () => {
    symlinkSync(OUTSIDE, join(HOME, 'swapped'))
    const sock = createServer()
    mkdirSync(join(HOME, 'with-socket'))
    await listen(sock, join(HOME, 'with-socket', 's'))
    for (const d of ['.specialist-agent/connectors', '.claude/skills']) mkdirSync(join(HOME, d), { recursive: true })
    try {
      const cases: [string, RegExp][] = [
        [join(HOME, 'swapped'), /goes through a link/],
        [join(HOME, 'with-socket'), /takes connections through this file/],
        [join(HOME, '.specialist-agent', 'connectors'), /holds settings or programs/],
        [join(HOME, '.claude', 'skills'), /holds settings or programs/],
        [dirname(findBwrap()!), /holds settings or programs/],
        [HOME, /whole home folder/],
        [dirname(HOME), /whole home folder/],
        ['/', /root of the disk/],
        ['/tmp', /system folder|whole home folder/],
        ['/proc', /system folder/],
        ['/run', /system folder/],
      ]
      for (const [folder, why] of cases) {
        const r = await run(['--folder', folder, '--', 'node', '-e', 'console.log("started")'])
        expect(r, folder).toMatchObject({ code: 1, out: '' })
        expect(r.err, folder).toMatch(why)
      }
    } finally {
      sock.close()
    }
  })

  it('variables: only the basic and the listed ones, and no value where another user could read it', async () => {
    const look = `const all = fs.readdirSync('/proc').filter((n) => /^\\d+$/.test(n)).map((n) => tryIt(() => fs.readFileSync('/proc/' + n + '/environ', 'utf8') + fs.readFileSync('/proc/' + n + '/cmdline', 'utf8'))).join()`
    const r = await inside(['--env', 'ALLOWED,ABSENT'], `${look}; say({ env: process.env, leaked: all.includes('top-' + 'secret'), child: sh('env'), pids: fs.readdirSync('/proc').filter((n) => /^\\d+$/.test(n)).length, parent: tryIt(() => process.kill(${process.pid}, 0)) })`, { env: { ALLOWED: 'yes-value' } })
    expect(Object.keys(r.env).sort()).toEqual(['ALLOWED', 'HOME', 'LANG', 'PATH', 'PWD', 'TMPDIR'])
    expect(r.env.ALLOWED).toBe('yes-value')
    expect(r.leaked).toBe(false)
    expect(r.child).not.toMatch(/SECRET/)
    expect(r.pids).toBeLessThan(6)
    expect(r.parent).toMatch(/^refused:ESRCH/)
    const p = open(['--env', 'ALLOWED', '--', 'node', '-e', 'console.log(1); setInterval(() => {}, 1000)'], { env: { ALLOWED: 'yes-value' } })
    const end = ended(p)
    await new Promise((r2) => p.stdout!.once('data', r2))
    const args = spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).stdout
    p.kill('SIGKILL')
    await end
    expect(args).toMatch(/bwrap/)
    expect(args).not.toMatch(/yes-value/)
  })

  it('a file the launcher had open does not reach the program', async () => {
    const fd = openSync(join(OUTSIDE, 'secret.txt'), 'r+')
    try {
      const r = await inside([], `say({ fds: fs.readdirSync('/proc/self/fd').map((n) => tryIt(() => fs.readlinkSync('/proc/self/fd/' + n))), via: tryIt(() => fs.readFileSync('/proc/self/fd/3', 'utf8')) })`, { stdio: [fd] })
      expect(r.fds.join()).not.toMatch(/secret/)
      expect(r.via).not.toBe('private')
    } finally {
      closeSync(fd)
    }
  })

  it('the keys of the session stay out: no namespace covers the keyring', async () => {
    const numbers = process.arch === 'arm64' ? [217, 218, 219] : [248, 249, 250]
    const py = `import ctypes,sys
l=ctypes.CDLL(None,use_errno=True)
b=ctypes.create_string_buffer(64)
def call(*a):
  r=l.syscall(*a)
  return 'refused:%d'%ctypes.get_errno() if r<0 else 'open'
if sys.argv[1]=='set':
  k=l.syscall(${numbers[0]},b'user',b'sa-key',b'private',7,-3)
  import subprocess
  print(k,flush=True)
  sys.exit(subprocess.call(sys.argv[2:]+[str(k)]))
print(call(${numbers[2]},11,int(sys.argv[2]),b,64,0),call(${numbers[2]},10,-3,b'user',b'sa-key',0),call(${numbers[0]},b'user',b'x',b'y',1,-3),call(${numbers[1]},b'user',b'sa-key',None,-3),b.value.decode() or 'empty')
try: print(open('/proc/keys').read())
except OSError as e: print('refused',e.errno)`
    // The key goes in the session of the launcher itself, as after a sign in.
    const go = (...cmd: string[]) => spawnSync('python3', ['-c', py, 'set', ...cmd, 'python3', '-c', py, 'read'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME, SA_LANG: 'en' } })
    expect(go().stdout).toMatch(/\nopen open open open private\n/)
    const r = go(process.execPath, MAIN, 'sandbox', '--')
    expect(r.stdout, r.stderr).toMatch(/^\d+\nrefused:1 refused:1 refused:1 refused:1 empty\nrefused 13\n$/)
  })

  // A detached child in its own session, which writes to the listed folder ten times a second and ignores the signals.
  const beat = (file: string, then: string) => `
    const c = cp.spawn('/bin/sh', ['-c', 'trap "" TERM HUP INT PIPE; while :; do echo x >> ${file}; sleep 0.1; done'], { detached: true, stdio: 'ignore' }); c.unref()
    process.on('SIGTERM', () => {}); while (!fs.existsSync('${file}')) await new Promise((r) => setTimeout(r, 50)); console.log('up'); ${then}`
  const HANG = 'setInterval(() => {}, 1000)'
  const ends: [string, string, (p: ChildProcess) => void][] = [
    ['the program ends', 'process.exit(7)', () => {}],
    ['stdin closes and the program ignores it', HANG, (p) => p.stdin!.end()],
    ['the launcher gets SIGTERM', HANG, (p) => p.kill('SIGTERM')],
    ['the launcher gets SIGKILL', HANG, (p) => p.kill('SIGKILL')],
  ]
  it.each(ends)('no child outlives it: %s', async (name, then, stop) => {
    const file = `beat-${ends.findIndex((e) => e[0] === name)}`
    const p = open(['--folder', WORK, '--', 'node', '-e', `${HELPERS};(async () => { ${beat(file, then)} })()`])
    const end = ended(p)
    await new Promise((r) => p.stdout!.once('data', r))
    stop(p)
    const r = await end
    if (then !== HANG) expect(r.code).toBe(7)
    if (name.includes('SIGTERM')) expect(r.code).toBe(143)
    await wait(500)
    const size = statSync(join(WORK, file)).size
    expect(size).toBeGreaterThan(0)
    await wait(1000)
    expect(statSync(join(WORK, file)).size).toBe(size)
  })

  it('stdout carries only the program, stdin reaches it whole, and the exit code comes back', async () => {
    const p = open(['--network', `localhost:${port}`, '--', 'node', '-e', 'let n=0;process.stdin.on("data",(d)=>n+=d.length).on("end",()=>{console.log(n);process.exit(5)})'])
    const end = ended(p)
    p.stdin!.end(Buffer.alloc(3_000_000, 'a'))
    expect(await end).toMatchObject({ code: 5, out: '3000000\n' })
  })

  it('npx: runs the prepared package, read-only, and refuses one that was not prepared', async () => {
    const dir = join(HOME, '.specialist-agent', 'connectors', '@scope+tool@1.2.3', 'node_modules')
    mkdirSync(join(dir, '@scope', 'tool'), { recursive: true })
    mkdirSync(join(dir, '.bin'))
    writeFileSync(join(dir, '@scope', 'tool', 'package.json'), JSON.stringify({ name: '@scope/tool', version: '1.2.3', bin: { 'other-name': 'run.js' } }))
    writeFileSync(join(dir, '@scope', 'tool', 'run.js'), `#!/usr/bin/env node\nconst fs = require('fs'); let w = 'wrote'; try { fs.writeFileSync(__filename, '') } catch (e) { w = e.code }\nconsole.log(JSON.stringify({ args: process.argv.slice(2), w }))\n`)
    chmodSync(join(dir, '@scope', 'tool', 'run.js'), 0o755)
    symlinkSync('../@scope/tool/run.js', join(dir, '.bin', 'other-name'))
    const ok = await run(['--', 'npx', '-y', '@scope/tool@1.2.3', 'a b', '--help'])
    expect(ok.code, ok.err).toBe(0)
    expect(JSON.parse(ok.out)).toEqual({ args: ['a b', '--help'], w: 'EROFS' })
    const missing = await run(['--', 'npx', '-y', '@scope/tool@1.2.4'])
    expect(missing).toMatchObject({ code: 1, out: '' })
    expect(missing.err).toMatch(/npm install --prefix .*@scope\+tool@1\.2\.4.* --ignore-scripts/)
    expect((await run(['--', 'npx', '-y', '@scope/tool@latest'])).err).toMatch(/exact version/)
  })

  it('the trial says which limit did not hold', async () => {
    expect(await trial({ bwrap: findBwrap()!, limits: NO_LIMITS_OPEN, packageDir: null, proxyDir: null })).toBe(null)
    const dir = join(TMP, 'shares-net')
    mkdirSync(dir)
    // A sandbox built without the network limit: the same arguments with the option taken out.
    writeFileSync(join(dir, 'bwrap'), `#!/bin/bash\na=(); for x in "$@"; do [ "$x" = --unshare-all ] && a+=(--unshare-ipc --unshare-pid --unshare-uts) || a+=("$x"); done\nexec ${findBwrap()} "\${a[@]}"\n`)
    chmodSync(join(dir, 'bwrap'), 0o755)
    expect(await trial({ bwrap: join(dir, 'bwrap'), limits: NO_LIMITS_OPEN, packageDir: null, proxyDir: null })).toMatch(/\bnet\b.*\bnetwork\b/)
  })
})
