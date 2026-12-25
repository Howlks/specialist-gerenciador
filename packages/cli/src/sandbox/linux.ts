// Starts a program inside bubblewrap (`bwrap`), with only what the limits open (`core/sandboxed-connector.md` R7 to R11).
import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { lstatSync, readlinkSync, realpathSync } from 'node:fs'
import { endianness } from 'node:os'
import type { Writable } from 'node:stream'
import type { Limits } from '@specialist-agent/core/sandbox'

/** Where the parts show inside the sandbox. */
export const INSIDE = {
  home: '/tmp/home',
  temp: '/tmp',
  node: '/opt/launcher/node',
  proxyDir: '/run/proxy',
  proxySocket: '/run/proxy/socket',
} as const

/** After stdin, stdout and stderr. `bwrap` closes it before the program starts. */
const FILTER_FD = 3

export interface SandboxParts {
  bwrap: string
  limits: Limits
  /** Prepared package folder, read-only. */
  packageDir: string | null
  /** Folder with the proxy's socket; null with an empty network list. */
  proxyDir: string | null
}

/** What `/usr` needs to run its programs. No certificates, names or accounts: nothing here belongs to the user. */
const ETC = ['/etc/alternatives', '/etc/ld.so.cache', '/etc/ld.so.conf', '/etc/ld.so.conf.d', '/etc/localtime']
const TOP = ['/bin', '/sbin', '/lib', '/lib32', '/lib64', '/libx32']

/** `/bin` and the like are links into `/usr` on most systems, and folders on the others. */
function topFolders(): string[] {
  return TOP.flatMap((p) => {
    try {
      return lstatSync(p).isSymbolicLink() ? ['--symlink', readlinkSync(p), p] : ['--ro-bind', p, p]
    } catch {
      return []
    }
  })
}

/**
 * The arguments up to `--`. The values of the variables are not here: any user of the computer reads the arguments of a
 * process, so `programEnv` goes in the environment of `bwrap`, which passes it on.
 */
export function bwrapArgs({ limits, packageDir, proxyDir }: Omit<SandboxParts, 'bwrap'>): string[] {
  return [
    // --unshare-all alone goes on without a user namespace when it cannot have one; --unshare-user fails.
    ...['--unshare-all', '--unshare-user', '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--seccomp', String(FILTER_FD)],
    ...['--ro-bind', '/usr', '/usr'],
    ...topFolders(),
    ...ETC.flatMap((p) => ['--ro-bind-try', p, p]),
    // The bind takes no device: opening the list of keys fails.
    ...['--proc', '/proc', '--ro-bind-try', '/dev/null', '/proc/keys', '--dev', '/dev', '--tmpfs', INSIDE.temp, '--dir', INSIDE.home],
    ...['--ro-bind', realpathSync(process.execPath), INSIDE.node + '/node'],
    ...(packageDir ? ['--ro-bind', packageDir, packageDir] : []),
    ...(proxyDir ? ['--ro-bind', proxyDir, INSIDE.proxyDir] : []),
    ...limits.folders.flatMap((f) => ['--bind', f, f]),
    ...['--chdir', limits.folders[0] ?? INSIDE.home, '--remount-ro', '/', '--'],
  ]
}

/** The numbers of `add_key`, `request_key` and `keyctl`, and the kernel's name for each processor (`linux/audit.h`). */
const KEY_CALLS: Partial<Record<NodeJS.Architecture, { arch: number; calls: number[] }>> = {
  x64: { arch: 0xc000003e, calls: [248, 249, 250] },
  arm64: { arch: 0xc00000b7, calls: [217, 218, 219] },
}

/**
 * The filter `bwrap` loads from `FILTER_FD`: the three calls of the kernel's keyring fail. No namespace covers the
 * keyring, so without this the program would read the keys of the person's session. The calls of another processor
 * mode (32 bits, x32) fail too: they have other numbers. Null: no filter for this processor.
 */
export function keyringFilter(cpu: NodeJS.Architecture = process.arch): Buffer | null {
  const at = KEY_CALLS[cpu]
  if (!at) return null
  // Each line of a BPF program: code, jump if true, jump if false, value.
  const lines: [number, number, number, number][] = [
    [0x20, 0, 0, 4], // load the processor
    [0x15, 0, 6, at.arch], // another one: fail
    [0x20, 0, 0, 0], // load the call
    [0x35, 4, 0, 0x40000000], // x32: fail
    ...at.calls.map((n, i): [number, number, number, number] => [0x15, 3 - i, 0, n]),
    [0x06, 0, 0, 0x7fff0000], // allow
    [0x06, 0, 0, 0x00050001], // fail with EPERM
  ]
  const out = Buffer.alloc(lines.length * 8)
  lines.forEach(([code, yes, no, value], n) => {
    const [w16, w32] = endianness() === 'LE' ? (['writeUInt16LE', 'writeUInt32LE'] as const) : (['writeUInt16BE', 'writeUInt32BE'] as const)
    out[w16](code, n * 8)
    out[n * 8 + 2] = yes
    out[n * 8 + 3] = no
    out[w32](value, n * 8 + 4)
  })
  return out
}

/** `sandboxReady` refuses this processor before; here it stops a call that skipped it. */
export class SandboxError extends Error {
  readonly code = 'no-filter'
  constructor(cpu: string) {
    super(`no keyring filter for ${cpu}`)
    this.name = 'SandboxError'
  }
}

/** Starts `bwrap` with the filter in `FILTER_FD`. `args` are the ones of `bwrapArgs` plus the program. */
export function startBwrap(file: string, args: string[], { stdio, ...opts }: Omit<SpawnOptions, 'stdio'> & { stdio: ('pipe' | 'inherit' | 'ignore')[] }): ChildProcess {
  const filter = keyringFilter()
  if (!filter) throw new SandboxError(process.arch)
  const p = spawn(file, args, { ...opts, stdio: [...stdio, 'pipe'] })
  const pipe = p.stdio[FILTER_FD] as Writable | null
  // bwrap may end before it reads the filter: the exit code already tells.
  pipe?.on('error', () => {})
  pipe?.end(filter)
  return p
}

/** The whole environment of the program (R7). */
export function programEnv(limits: Limits, packageDir: string | null, from: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const env: Record<string, string> = {
    PATH: [...(packageDir ? [packageDir + '/node_modules/.bin'] : []), INSIDE.node, '/usr/local/bin', '/usr/bin', '/bin'].join(':'),
    LANG: from.LANG || 'C.UTF-8',
    HOME: INSIDE.home,
    TMPDIR: INSIDE.temp,
  }
  for (const name of limits.env) if (from[name] !== undefined) env[name] = from[name]
  return env
}
