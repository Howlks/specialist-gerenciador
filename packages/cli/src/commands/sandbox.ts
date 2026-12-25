// `specialist-agent sandbox`: starts one program with only the limits given, or does not start it
// (`core/sandboxed-connector.md`). Its stdout belongs to the program: everything said here goes to stderr.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { constants, homedir } from 'node:os'
import { join } from 'node:path'
import { CONNECTORS_DIR, npxCommand, packageFolder, prepareArgs, type NpxCommand } from '@specialist-agent/core/sandbox'
import { PolicyError } from '@specialist-agent/core/node/policy'
import { socketsIn } from '@specialist-agent/core/node/sandbox'
import { UsageError, type Flags } from '../args.ts'
import { say as tx } from '../lang.ts'
import { commandRefusal } from '../policy.ts'
import { problemText, readLimits } from '../sandbox/limits.ts'
import { bwrapArgs, INSIDE, programEnv, startBwrap } from '@specialist-agent/core/node/sandbox-linux'
import { BRIDGE, startProxy, type Proxy } from '../sandbox/proxy.ts'
import { sandboxReady } from '../sandbox/ready.ts'
import { CLI, quoteArg, tilde } from '../ui.ts'

/** After the AI closes the conversation, the program has this long to end on its own. */
const GRACE = 3000

const warn = (text: string) => process.stderr.write(`${CLI} sandbox: ${text}\n`)

/** The program of a prepared package, chosen as npx does: the only one, or the one with the package's name. */
export function packageProgram(dir: string, p: NpxCommand): string | null {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'node_modules', ...p.name.split('/'), 'package.json'), 'utf8')) as { version?: string; bin?: string | Record<string, string> }
    if (pkg.version !== p.version) return null
    const short = p.name.split('/').at(-1)!
    const bin = typeof pkg.bin === 'string' ? { [short]: pkg.bin } : (pkg.bin ?? {})
    const names = Object.keys(bin)
    const name = new Set(Object.values(bin)).size === 1 ? names[0]! : names.find((n) => n === short)
    const file = name && /^[\w.-]+$/.test(name) ? join(dir, 'node_modules', '.bin', name) : null
    return file && existsSync(file) ? file : null
  } catch {
    return null
  }
}

export async function cmdSandbox(command: string[], flags: Flags, { platform = process.platform }: { platform?: NodeJS.Platform } = {}): Promise<number> {
  let proxy: Proxy | null = null
  try {
    if (!command.length) throw new UsageError(tx(`Diga o programa depois de --. Exemplo: ${CLI} sandbox -- npx -y pacote@1.2.3`, `Say which program after --. Example: ${CLI} sandbox -- npx -y package@1.2.3`))
    // First of all: the answer is the same on every system, and nothing of a forbidden connector is looked at.
    const forbidden = policyStop(command)
    if (forbidden) return refuse({ why: forbidden })
    if (platform !== 'linux') return refuse((await sandboxReady(platform)) as { why: string })
    const limits = readLimits(flags, { exact: true })
    const sockets = socketsIn(limits.folders)
    if (sockets.length) return refuse({ why: sockets.map((value) => problemText({ code: 'socket', value })).join('; ') })

    let packageDir: string | null = null
    let program = command
    if (command[0] === 'npx') {
      const npx = npxCommand(command)
      if (!npx) return refuse({ why: tx('o npx só roda aqui com um pacote na versão exata: npx -y pacote@1.2.3', 'npx only runs here with a package at an exact version: npx -y package@1.2.3') })
      const dir = join(homedir(), ...CONNECTORS_DIR, packageFolder(npx))
      const file = packageProgram(dir, npx)
      if (!file) return refuse({ why: tx('este pacote ainda não foi baixado, ou não tem um programa. Rode antes: ', 'this package was not downloaded yet, or has no program. Run first: ') + ['npm', ...prepareArgs(dir, npx)].map(quoteArg).join(' ') })
      packageDir = realpathSync(dir)
      program = [file.replace(dir, () => packageDir!), ...npx.args]
    }
    if (limits.network.length) proxy = await startProxy(limits.network, (host) => warn(tx(`conexão recusada, fora da lista: ${host}`, `connection refused, not on the list: ${host}`)))
    const parts = { limits, packageDir, proxyDir: proxy && realpathSync(proxy.dir) }
    const ready = await sandboxReady(platform, parts)
    if (!ready.ok) return refuse(ready)
    const inside = proxy ? [INSIDE.node + '/node', '-e', BRIDGE, '--', ...program] : program
    return await start(ready.bwrap, [...bwrapArgs(parts), ...inside], programEnv(limits, packageDir))
  } catch (err) {
    warn(err instanceof Error ? err.message : String(err))
    return 1
  } finally {
    proxy?.close()
  }
}

/** The team policy, read at every start: a rule made after the connector was installed counts too (core/team-policy.md R20). */
function policyStop(command: readonly string[]): string | null {
  try {
    return commandRefusal(command)
  } catch (err) {
    if (!(err instanceof PolicyError)) throw err
    const problems = err.files.map((f) => `${tilde(f.file)}: ${f.problems.map((p) => tx(p.pt, p.en)).join('; ')}`)
    return tx('a política da equipe tem problemas: ', 'the team policy has problems: ') + problems.join('; ')
  }
}

function refuse({ why }: { why: string }): number {
  warn(tx(`não abri o programa: ${why}`, `the program was not started: ${why}`))
  return 1
}

/** Killing `bwrap` ends the sandbox's first process, and the system then ends every process inside, detached ones too. */
function start(file: string, args: string[], env: Record<string, string>): Promise<number> {
  return new Promise((done) => {
    const p = startBwrap(file, args, { env, stdio: ['pipe', 'inherit', 'inherit'] })
    const kill = () => void p.kill('SIGKILL')
    let timer: NodeJS.Timeout | undefined
    let ended: NodeJS.Signals | null = null
    const signals = (['SIGTERM', 'SIGINT', 'SIGHUP'] as const).map((s) => [s, () => ((ended = s), kill())] as const)
    for (const [s, f] of signals) process.on(s, f)
    const closed = () => (timer ??= setTimeout(kill, GRACE))
    process.stdin.on('end', closed).on('close', closed).on('error', closed)
    p.stdin!.on('error', () => {})
    process.stdin.pipe(p.stdin!)
    const finish = (code: number) => {
      clearTimeout(timer)
      for (const [s, f] of signals) process.off(s, f)
      process.stdin.off('end', closed).off('close', closed).off('error', closed)
      process.stdin.unpipe(p.stdin!)
      process.stdin.destroy()
      done(code)
    }
    p.on('error', (e) => (warn(e.message), finish(1)))
    p.on('exit', (code, signal) => finish(code ?? 128 + constants.signals[ended ?? signal ?? 'SIGKILL']))
  })
}
