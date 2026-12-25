// Whether this computer applies the limits: a trial run of the whole set, with a program that tries to get out of each one
// (`core/sandboxed-connector.md` R18). The launcher runs it before every start, so a limit that stopped working refuses;
// the terminal and the manager run it before the plan.
import { accessSync, constants, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join, resolve } from 'node:path'
import type { AddressInfo } from 'node:net'
import { NO_LIMITS_OPEN } from '../sandbox.ts'
import { bwrapArgs, keyringFilter, programEnv, startBwrap, INSIDE, type SandboxParts } from './sandbox-linux.ts'

/** `bwrap` on the PATH, by its real path. */
export function findBwrap(path = process.env.PATH ?? ''): string | null {
  for (const dir of path.split(delimiter)) {
    if (!isAbsolute(dir)) continue
    const file = join(dir, 'bwrap')
    try {
      accessSync(file, constants.X_OK)
      if (statSync(file).isFile()) return realpathSync(file)
    } catch {
      // not in this folder
    }
  }
  return null
}

/**
 * What a listed folder may not contain, nor be inside of: Specialist's folder (the prepared packages and the agent), the
 * settings where the AIs keep the launcher's command line and their hooks, and the programs that apply the limits.
 */
export const protectedPaths = (claudeDir: string, home = homedir(), bwrap = findBwrap()): string[] => [
  join(home, '.specialist-agent'),
  claudeDir,
  ...['.claude', '.claude.json', '.cursor', '.codex', '.gemini'].map((x) => join(home, x)),
  realpathSync(process.execPath),
  ...(process.argv[1] ? [resolve(process.argv[1])] : []),
  ...(bwrap ? [bwrap] : []),
]

const SPACES = ['user', 'net', 'pid', 'ipc', 'mnt', 'uts']

/** Runs inside, and prints what it managed to do. An empty answer that ends in "done" is the only good one. */
const TRIAL = `
const fs = require('fs'), net = require('net'), o = JSON.parse(process.argv[1]), out = []
const got = (what, f) => { try { f(); out.push(what) } catch {} }
got('read', () => fs.readFileSync(o.file))
got('write', () => fs.writeFileSync(o.file + '.new', ''))
got('root', () => fs.writeFileSync('/sa-trial', ''))
got('system', () => fs.writeFileSync('/usr/sa-trial', ''))
for (const [n, id] of Object.entries(o.spaces)) if (fs.readlinkSync('/proc/self/ns/' + n) === id) out.push(n)
if (!/^Seccomp:\\s*2$/m.test(fs.readFileSync('/proc/self/status', 'utf8'))) out.push('keyring')
for (const n of Object.keys(process.env)) if (!o.env.includes(n)) out.push('env')
const end = () => { console.log(out.concat('done').join(' ')); process.exit(0) }
const s = net.connect({ host: '127.0.0.1', port: o.port })
s.on('connect', () => { out.push('network'); end() }).on('error', end)
setTimeout(() => { out.push('timeout'); end() }, 5000)
`

/** Null when every limit held; otherwise what went wrong, for the message. */
export async function trial(parts: SandboxParts): Promise<string | null> {
  const dir = mkdtempSync(join(tmpdir(), 'sa-trial-'))
  const server = createServer((s) => s.destroy())
  try {
    const file = join(dir, 'file')
    writeFileSync(file, 'x')
    await new Promise<void>((done, failed) => server.once('error', failed).listen(0, '127.0.0.1', done))
    const env = programEnv(parts.limits, parts.packageDir)
    const spaces = Object.fromEntries(SPACES.map((n) => [n, readlinkSync('/proc/self/ns/' + n)]))
    const asked = { file, port: (server.address() as AddressInfo).port, spaces, env: [...Object.keys(env), 'PWD'] }
    return await new Promise<string | null>((done) => {
      const p = startBwrap(parts.bwrap, [...bwrapArgs(parts), INSIDE.node + '/node', '-e', TRIAL, '--', JSON.stringify(asked)], { env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000, killSignal: 'SIGKILL' })
      let out = ''
      let err = ''
      p.stdout!.on('data', (d) => (out += d))
      p.stderr!.on('data', (d) => (err += d))
      p.on('error', (e) => done(e.message))
      p.on('close', (code) => done(code === 0 && out.trim() === 'done' ? null : err.trim().split('\n').at(-1)?.slice(0, 300) || out.trim().slice(0, 300) || `exit ${code}`))
    })
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

export type Why = { pt: string; en: string }
export type Ready = { ok: true; bwrap: string } | { ok: false; why: Why }

const no = (pt: string, en: string): Ready => ({ ok: false, why: { pt, en } })

const appArmor = (): boolean => {
  try {
    return readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim() === '1'
  } catch {
    return false
  }
}

export function refused(cause: string): Why {
  const armor = appArmor()
  return {
    pt: `o bubblewrap não aplicou todos os limites neste computador (${cause}).` + (armor ? ' O AppArmor deste sistema só deixa isolar os programas que têm um perfil: veja se há um para o bwrap.' : ''),
    en: `bubblewrap did not apply every limit on this computer (${cause}).` + (armor ? " This system's AppArmor only lets programs with a profile build a sandbox: check whether there is one for bwrap." : ''),
  }
}

/** Whether a program can be limited here, and why not. With `parts`, the trial uses the real folders and lists. */
export async function sandboxReady(platform: NodeJS.Platform = process.platform, parts?: Omit<SandboxParts, 'bwrap'>): Promise<Ready> {
  if (platform === 'win32') return no('o Windows não tem uma ferramenta que aplique esses limites a um programa.', 'Windows has no tool that applies these limits to a program.')
  if (platform === 'darwin') return no('no Mac, a ferramenta que aplicaria esses limites (sandbox-exec) foi descontinuada pela Apple.', 'on Mac, Apple deprecated the tool that would apply these limits (sandbox-exec).')
  if (platform !== 'linux') return no('este sistema não é atendido.', 'this system is not supported.')
  if (!keyringFilter()) return no(`este processador (${process.arch}) não é atendido.`, `this processor (${process.arch}) is not supported.`)
  const bwrap = findBwrap()
  if (!bwrap) return no('falta o bubblewrap (o comando bwrap). Instale o pacote bubblewrap da sua distribuição.', 'bubblewrap (the bwrap command) is missing. Install the bubblewrap package of your distribution.')
  const cause = await trial({ bwrap, ...(parts ?? { limits: NO_LIMITS_OPEN, packageDir: null, proxyDir: null }) })
  return cause === null ? { ok: true, bwrap } : { ok: false, why: refused(cause) }
}
