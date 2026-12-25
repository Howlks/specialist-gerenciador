// Runs programs without freezing the window: full PATH, real-time output and cancellation.
import { AsyncLocalStorage } from 'node:async_hooks'
import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, win32 } from 'node:path'
import type { OS } from '../shared/types.ts'
import type { Env } from './env.ts'

/** The output a run keeps, in characters: what comes after is dropped. */
export const MAX_OUT = 2 * 1024 * 1024

export const pathKey = (env: Env) => Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'

/** Path separator and join of the requested system (the tests simulate one system on another). */
const pathsOf = (os: OS) => (os === 'win' ? win32 : posix)

// Apps opened from Finder or the Start menu do not inherit the terminal PATH. Asks the login shell.
export function loginShellPath(os: OS, env: Env, timeout = 5000): Promise<string | null> {
  if (os === 'win') return Promise.resolve(null)
  const shell = env.SHELL || (os === 'mac' ? '/bin/zsh' : '/bin/bash')
  return new Promise((resolve) => {
    try {
      execFile(shell, ['-ilc', 'printf "__SA__%s__SA__" "$PATH"'], { timeout, env }, (_err, out) => {
        const m = /__SA__(.*?)__SA__/s.exec(String(out || ''))
        resolve(m ? m[1]! : null)
      })
    } catch {
      resolve(null)
    }
  })
}

// Joins the shell PATH, the process PATH and the folders where installers usually put programs.
export function buildPath({ os, home, env, loginPath = null, more = [] }: { os: OS; home: string; env: Env; loginPath?: string | null; more?: string[] }) {
  const { delimiter, join } = pathsOf(os)
  const parts: string[] = []
  const add = (p: string | undefined) => {
    if (p && !parts.includes(p)) parts.push(p)
  }
  String(loginPath || '').split(delimiter).forEach(add)
  String(env[pathKey(env)] || '').split(delimiter).forEach(add)
  more.forEach(add)
  add(join(home, '.local', 'bin'))
  if (os === 'win') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming')
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    ;[join(appData, 'npm'), join(local, 'Programs', 'Git', 'cmd'), 'C:\\Program Files\\Git\\cmd', 'C:\\Program Files\\nodejs', join(home, '.cargo', 'bin'), join(local, 'Microsoft', 'WindowsApps')].forEach(add)
  } else {
    ;['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin', join(home, '.npm-global', 'bin'), join(home, '.bun', 'bin'), join(home, '.cargo', 'bin'), '/home/linuxbrew/.linuxbrew/bin'].forEach(add)
  }
  return parts.join(delimiter)
}

const isFile = (p: string) => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

// Looks for a program on the PATH, like "which".
export function which(cmd: string, { os, path }: { os: OS; path: string }): string | null {
  const { delimiter, isAbsolute, join } = pathsOf(os)
  if (isAbsolute(cmd)) return isFile(cmd) ? cmd : null
  const exts = os === 'win' ? ['.exe', '.cmd', '.bat', '.com', ''] : ['']
  for (const dir of String(path || '').split(delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      const full = join(dir, cmd + (cmd.toLowerCase().endsWith(ext) ? '' : ext))
      if (isFile(full)) return full
    }
  }
  return null
}

interface Resolved {
  file: string
  pre: string[]
  shell?: boolean
}

// On Windows, npm programs are .cmd files, which Node does not run without a shell.
// Reads the .cmd to find the script and runs it with node, without a shell and without quoting problems.
export function nodeShim(cmdFile: string, { os, path }: { os: OS; path: string }): Resolved | null {
  try {
    const m = /"%(?:~)?dp0%\\([^"]+\.(?:js|cjs|mjs))"/i.exec(readFileSync(cmdFile, 'utf8'))
    if (!m) return null
    const script = join(dirname(cmdFile), m[1]!)
    const local = join(dirname(cmdFile), 'node.exe')
    const node = existsSync(local) ? local : which('node', { os, path })
    return node && existsSync(script) ? { file: node, pre: [script] } : null
  } catch {
    return null
  }
}

/** Characters that cmd.exe treats as a command or expands, even inside quotes: there is no reliable escape. */
export const unsafeInCmd = (a: string) => /["%&|<>^!\r\n]/.test(a)

// Quotes for cmd.exe when there is no other way.
export const winQuote = (a: string) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : '"' + String(a).replace(/"/g, '\\"') + '"')

export interface RunOptions {
  cwd?: string
  timeout?: number
  onData?: (text: string, from: 'out' | 'err') => void
  shell?: boolean | string
  input?: string
}

export interface RunResult {
  code: number | null
  out: string
  err: string
  signal?: NodeJS.Signals | null
  error?: string
  missing?: boolean
}

export type Exec = ReturnType<typeof createExec>

/** After SIGTERM, how long to wait before SIGKILL (and before letting go of a process that does not close its output). */
const GRACE_MS = 3000

export function createExec({ os, env, home, path, graceMs = GRACE_MS }: { os: OS; env: Env; home: string; path?: string; graceMs?: number }) {
  let PATH = path || buildPath({ os, home, env })
  // Each process keeps the queue job that opened it (the fn step too): cancelling kills only its own.
  const children = new Map<ChildProcess, string | undefined>()
  // SIGKILL scheduled per process: leaves the queue when the group no longer exists.
  const killTimers = new Map<ChildProcess, ReturnType<typeof setTimeout>>()
  const currentGroup = new AsyncLocalStorage<string>()
  const fullEnv = () => ({ ...env, [pathKey(env)]: PATH, FORCE_COLOR: '0', NO_COLOR: '1', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' })

  function resolve(cmd: string): Resolved | null {
    const found = which(cmd, { os, path: PATH })
    if (!found) return null
    if (os === 'win' && /\.(cmd|bat)$/i.test(found)) return nodeShim(found, { os, path: PATH }) || { file: found, pre: [], shell: true }
    return { file: found, pre: [] }
  }

  function kill(child: ChildProcess) {
    if (!child || child.exitCode !== null) return
    try {
      // By its full path: with a PATH that lacks System32, a failed start would be an uncaught error and take the agent down.
      if (os === 'win') spawn(join(env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }).on('error', () => child.kill())
      else {
        process.kill(-(child.pid || 0), 'SIGTERM')
        // Whoever ignores SIGTERM gets SIGKILL on the whole group.
        const pid = child.pid || 0
        if (killTimers.has(child)) return
        const t = setTimeout(() => {
          killTimers.delete(child)
          try {
            process.kill(-pid, 'SIGKILL')
          } catch {
            // already finished
          }
        }, graceMs)
        t.unref()
        killTimers.set(child, t)
      }
    } catch {
      try {
        child.kill('SIGTERM')
      } catch {
        // already finished
      }
    }
  }

  // Runs and collects the output. onData receives each chunk of text (for the live log).
  function spawnCapture(file: string, args: string[], { cwd, timeout = 0, onData, shell = false, input }: RunOptions = {}): Promise<RunResult> {
    return new Promise((done) => {
      let out = ''
      let err = ''
      let finished = false
      let child: ChildProcess | null = null
      let timer: ReturnType<typeof setTimeout> | null = null
      const finish = (r: Partial<RunResult>) => {
        if (finished) return
        finished = true
        if (timer) clearTimeout(timer)
        if (child) {
          children.delete(child)
          // A grandchild may keep writing: after the end nobody listens to the output anymore.
          child.stdout?.removeAllListeners('data')
          child.stderr?.removeAllListeners('data')
          child.stdout?.destroy()
          child.stderr?.destroy()
          // Group already empty: the scheduled SIGKILL has nothing left to kill (and the pgid could belong to another).
          const t = killTimers.get(child)
          if (t) {
            let alive = true
            try {
              process.kill(-(child.pid || 0), 0)
            } catch {
              alive = false
            }
            if (!alive) {
              clearTimeout(t)
              killTimers.delete(child)
            }
          }
        }
        done({ code: null, ...r, out, err })
      }
      try {
        child = spawn(file, args, { cwd, env: fullEnv(), shell, windowsHide: true, detached: os !== 'win' })
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        return finish({ code: null, error: code || (e as Error).message, missing: code === 'ENOENT' })
      }
      const c = child
      children.set(c, currentGroup.getStore())
      if (timeout) timer = setTimeout(() => kill(c), timeout)
      const take = (from: 'out' | 'err') => (buf: Buffer) => {
        if (finished) return
        const s = buf.toString('utf8')
        if (from === 'out' && out.length < MAX_OUT) out += s
        if (from === 'err' && err.length < MAX_OUT) err += s
        onData?.(s, from)
      }
      c.stdout?.on('data', take('out'))
      c.stderr?.on('data', take('err'))
      c.on('error', (e: NodeJS.ErrnoException) => finish({ code: null, error: e.code || e.message, missing: e.code === 'ENOENT' }))
      c.on('close', (code, signal) => finish({ code, signal }))
      // A grandchild that inherited the output can hold 'close' forever: after 'exit' it only waits a little.
      c.on('exit', (code, signal) => setTimeout(() => finish({ code, signal }), graceMs).unref())
      if (input != null) c.stdin?.end(input)
      else c.stdin?.end()
    })
  }

  // Known program (claude, git, npm...): looks for it on the PATH and runs it without a shell.
  async function tool(cmd: string, args: string[] = [], opts: RunOptions = {}): Promise<RunResult> {
    const r = resolve(cmd)
    if (!r) return { code: null, out: '', err: '', missing: true }
    // Through cmd.exe an argument with & | % " becomes a command: does not run, and the caller uses the path through the files.
    if (r.shell && args.some(unsafeInCmd)) return { code: null, out: '', err: 'argumento inseguro para o cmd.exe / unsafe argument for cmd.exe', missing: true }
    if (r.shell) return spawnCapture([winQuote(r.file), ...args.map(winQuote)].join(' '), [], { ...opts, shell: true })
    return spawnCapture(r.file, [...r.pre, ...args], opts)
  }

  // Command line from the catalog. On Windows it goes through cmd.exe; on Mac and Linux, through bash.
  const shellCmd = (line: string, opts: RunOptions = {}) => spawnCapture(line, [], { ...opts, shell: os === 'win' ? true : existsSync('/bin/bash') ? '/bin/bash' : true })

  // After installing Git, Node or uv, the PATH changes. On Windows it is in the registry; on Mac and Linux, in the shell.
  async function refreshPath() {
    if (os === 'win') {
      const r = await spawnCapture('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { timeout: 15000 })
      const more = r.code === 0 && r.out ? r.out.trim().split(';').filter(Boolean) : []
      PATH = buildPath({ os, home, env, loginPath: null, more: [...more, ...PATH.split(pathsOf(os).delimiter)] })
    } else {
      const login = await loginShellPath(os, env)
      PATH = buildPath({ os, home, env: { ...env, [pathKey(env)]: PATH }, loginPath: login })
    }
    return PATH
  }

  return {
    refreshPath,
    get path() {
      return PATH
    },
    setPath(p: string) {
      PATH = p
    },
    has: (cmd: string) => !!which(cmd, { os, path: PATH }),
    which: (cmd: string) => which(cmd, { os, path: PATH }),
    run: spawnCapture,
    tool,
    shell: shellCmd,
    killAll() {
      for (const c of children.keys()) kill(c)
    },
    /** Everything opened inside fn (including after await) is tagged with the group. */
    withGroup: <T>(group: string, fn: () => T): T => currentGroup.run(group, fn),
    /** Kills only the processes opened with the group; the others go on. */
    killGroup(group: string) {
      for (const [c, g] of children) if (g === group) kill(c)
    },
  }
}

/** What the other parts need from the runner (the tests pass a fake one). */
export type ExecLike = Pick<Exec, 'has' | 'which' | 'tool' | 'shell' | 'killAll'> & Partial<Pick<Exec, 'refreshPath' | 'withGroup' | 'killGroup'>>
