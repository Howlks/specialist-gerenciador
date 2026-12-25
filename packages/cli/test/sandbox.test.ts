// The sandbox from the terminal, on any system: what refuses to start, the Limits block of the plan and the proxy
// (`core/sandboxed-connector.md`). The real sandbox is in sandbox-system.test.ts.
import { readdirSync, realpathSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NO_LIMITS_OPEN } from '@specialist-agent/core/sandbox'
import { cmdSandbox } from '../src/commands/sandbox.ts'
import { TOOLS } from '../src/mcp/tools.ts'
import { run } from '../src/run.ts'
import { bwrapArgs, keyringFilter, programEnv } from '@specialist-agent/core/node/sandbox-linux'
import { isPublic, startProxy, writtenHost } from '../src/sandbox/proxy.ts'
import { refused } from '@specialist-agent/core/node/sandbox-ready'
import { sandboxReady } from '../src/sandbox/ready.ts'
import { tempFolder } from './temp-folder.ts'

let out: string[]
let err: string[]
beforeEach(() => {
  out = []
  err = []
  vi.stubEnv('SA_LANG', 'en')
  vi.stubEnv('SPECIALIST_LANG', 'en')
  vi.spyOn(console, 'log').mockImplementation((l = '') => void out.push(String(l)))
  vi.spyOn(console, 'error').mockImplementation((l = '') => void err.push(String(l)))
  vi.spyOn(process.stderr, 'write').mockImplementation((l) => (err.push(String(l)), true))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})
const text = () => out.join('\n')

describe('sandbox', () => {
  it('refuses on Windows and on Mac, on stderr only, whatever the limits (R11, R18)', async () => {
    for (const [platform, why] of [['win32', /Windows has no tool/], ['darwin', /Apple deprecated/], ['freebsd', /not supported/]] as const) {
      err = []
      expect(await cmdSandbox(['node', '-e', '1'], {}, { platform })).toBe(1)
      expect(err.join(''), platform).toMatch(why)
      expect(err.join('')).toMatch(/the program was not started/)
      expect(await sandboxReady(platform)).toMatchObject({ ok: false })
    }
    expect(out).toEqual([])
    expect(await run(['sandbox', '--network', 'x.com'])).toBe(1)
    expect(err.join('')).toMatch(/Say which program after --/)
  })

  it('says in Portuguese and in English why it refused', () => {
    expect(refused('x').en).toMatch(/did not apply every limit on this computer \(x\)/)
    expect(refused('x').pt).toMatch(/não aplicou todos os limites neste computador \(x\)/)
  })

  it('builds the arguments with every space closed and no value of a variable (R7, R10)', () => {
    const limits = { network: [], folders: ['/w/a', '/w/b'], env: ['KEY', 'ABSENT'] }
    const args = bwrapArgs({ limits, packageDir: '/p', proxyDir: null })
    expect(args.slice(0, 8)).toEqual(['--unshare-all', '--unshare-user', '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--seccomp', '3'])
    expect(args.slice(-11)).toEqual(['--bind', '/w/a', '/w/a', '--bind', '/w/b', '/w/b', '--chdir', '/w/a', '--remount-ro', '/', '--'])
    expect(args).not.toContain('--share-net')
    expect(programEnv(limits, '/p', { KEY: 'v', SECRET: 's', LANG: 'pt_BR.UTF-8' })).toEqual({ PATH: '/p/node_modules/.bin:/opt/launcher/node:/usr/local/bin:/usr/bin:/bin', LANG: 'pt_BR.UTF-8', HOME: '/tmp/home', TMPDIR: '/tmp', KEY: 'v' })
    expect(bwrapArgs({ limits: NO_LIMITS_OPEN, packageDir: null, proxyDir: null })).not.toContain('--bind')
  })

  it('filters the calls of the keyring, on the processors it knows', () => {
    for (const [cpu, arch, calls] of [['x64', 0xc000003e, [248, 249, 250]], ['arm64', 0xc00000b7, [217, 218, 219]]] as const) {
      const f = keyringFilter(cpu)!
      // Runs the program as the kernel does.
      const verdict = (a: number, nr: number) => {
        let acc = 0
        for (let n = 0; ; n++) {
          const [code, yes, no, k] = [f.readUInt16LE(n * 8), f[n * 8 + 2]!, f[n * 8 + 3]!, f.readUInt32LE(n * 8 + 4)]
          if (code === 0x20) acc = k === 4 ? a : nr
          else if (code === 0x06) return k === 0x7fff0000 ? 'allow' : k === 0x00050001 ? 'fail' : k
          else n += (code === 0x15 ? acc === k : acc >= k) ? yes : no
        }
      }
      for (const nr of calls) expect(verdict(arch, nr)).toBe('fail')
      for (const nr of [0, 1, 59, calls[0] - 1, calls[2] + 1, 435]) expect(verdict(arch, nr)).toBe('allow')
      expect(verdict(arch, 0x40000000 + 1)).toBe('fail')
      expect(verdict(0x40000003, 1)).toBe('fail')
    }
    expect(keyringFilter('ppc64')).toBe(null)
  })
})

describe('install --sandbox', () => {
  const plan = (...args: string[]) => run(['install', 'godot-mcp', 'context7', 'supabase-mcp', 'ollama', '--dry-run', '--sandbox', ...args])

  it('shows the limits before the commands, with the empty lists and what has no limits (R15)', async () => {
    const work = realpathSync(tempFolder('sa-sandbox-plan-'))
    expect(await plan('--os', 'linux', '--network', 'api.example.com', '--folder', work)).toBe(0)
    const t = text()
    expect(t.indexOf('Limits')).toBeGreaterThan(0)
    expect(t.indexOf('Limits')).toBeLessThan(t.indexOf('Commands, in order'))
    expect(t).toMatch(/network: api\.example\.com\n/)
    expect(t).toMatch(/folders: .*\(reads and writes\)\n\s+variables: none/)
    expect(t).toMatch(/No limits: .*Ollama/)
    expect(t).toMatch(/remote connector: it cannot be sandboxed/)
    expect(t).toMatch(/sandbox only covers a connector that runs with npx/)
    expect(t).toMatch(/npm install --prefix .* --ignore-scripts .*@coding-solo\/godot-mcp@/)
    expect(t).toMatch(/claude mcp add --scope user godot -- npx -y specialist-agent\S* sandbox --network api\.example\.com --folder .* -- npx -y @coding-solo\/godot-mcp@/)
  })

  it('skips the connectors on Windows and Mac, and says why (R14)', async () => {
    for (const os of ['win', 'mac']) {
      out = []
      expect(await run(['install', 'godot-mcp', '--dry-run', '--sandbox', '--os', os])).toBe(0)
      expect(text(), os).toMatch(/this system has no sandbox/)
      expect(text(), os).toMatch(/No sandbox: /)
      expect(text(), os).not.toMatch(/claude mcp add/)
      expect(text(), os).not.toMatch(/No limits: |godotengine|winget install|brew install/)
    }
  })

  it('refuses a limit without --sandbox, another AI and every bad limit at once (R5, R16)', async () => {
    const wrong: [string[], RegExp][] = [
      [['--network', 'x.com'], /--network option only works with --sandbox/],
      [['--sandbox', '--ai', 'cursor'], /only covers Claude Code/],
      [['--sandbox', '--network', 'https://x.com,localhost', '--folder', '/none-here', '--env', '1A,PATH'], /https:\/\/x\.com[^]*localhost needs the port[^]*none-here[^]*1A[^]*PATH/],
    ]
    for (const [args, why] of wrong) {
      err = []
      expect(await run(['install', 'godot-mcp', '--dry-run', '--os', 'linux', ...args])).toBe(1)
      expect(err.join('\n')).toMatch(why)
    }
  })

  it('no AI chooses a limit: the tools of the connector take none (R17)', () => {
    expect(JSON.stringify(TOOLS.map((t) => t.inputSchema))).not.toMatch(/sandbox|limits|"network"|"folder"/i)
  })
})

describe('proxy', () => {
  it('knows the addresses of the internet from the ones of this computer and the local network (R19)', () => {
    for (const h of ['127.0.0.1', '[::1]', 'localhost', 'a.example']) expect(writtenHost(`http://${h}:8188/x?y`), h).toBe(h)
    expect(writtenHost('http://127.0.0.1')).toBe('127.0.0.1')
    // What `URL` would turn into 127.0.0.1 or [::1] is no host at all.
    for (const h of ['127.1', '2130706433', '0x7f.1', '0177.0.0.1', '127%2E0.0.1', '127.0.0.1.', 'x@127.0.0.1', '[0:0:0:0:0:0:0:1]', '/127.0.0.1']) expect(writtenHost(`http://${h}:8188/`), h).toBe('')
    for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700::1111']) expect(isPublic(ip), ip).toBe(true)
    for (const ip of ['127.0.0.1', '0.0.0.0', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '224.0.0.1', '255.255.255.255', '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fe80::1', 'fd00::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', 'x']) expect(isPublic(ip), ip).toBe(false)
  })

  it.runIf(process.platform !== 'win32')('refuses a listed name that answers with a private address, and tells it once', async () => {
    const told: string[] = []
    const resolve = vi.fn(async (host: string) => (host === 'mixed.example' ? ['127.0.0.1', '10.0.0.1'] : ['169.254.169.254']))
    const proxy = await startProxy(['mixed.example', 'meta.example:80'], (h) => told.push(h), resolve)
    const ask = (line: string) =>
      new Promise<string>((done) => {
        let got = ''
        const s = connect({ path: join(proxy.dir, 'socket') }, () => s.write(line + '\r\nHost: x\r\n\r\n'))
        s.on('data', (d) => (got += d)).on('close', () => done(got.split('\r\n')[0]!))
      })
    try {
      expect(await ask('CONNECT mixed.example:443 HTTP/1.1')).toMatch(/403/)
      expect(await ask('CONNECT mixed.example:443 HTTP/1.1')).toMatch(/403/)
      expect(await ask('GET http://meta.example/latest HTTP/1.1')).toMatch(/403/)
      expect(await ask('GET /latest HTTP/1.1')).toMatch(/400/)
      expect(resolve).toHaveBeenCalledTimes(3)
      expect(await ask('CONNECT off.example:443 HTTP/1.1')).toMatch(/403/)
      expect(resolve).toHaveBeenCalledTimes(3)
      expect(told).toEqual(['mixed.example:443', 'meta.example:80', 'off.example:443'])
    } finally {
      proxy.close()
    }
    expect(() => readdirSync(proxy.dir)).toThrow()
  })
})
