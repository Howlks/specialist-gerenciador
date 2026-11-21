// Roda programas sem travar a janela: PATH completo, saída em tempo real e cancelamento.
import { AsyncLocalStorage } from 'node:async_hooks'
import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, win32 } from 'node:path'
import type { OS } from '../shared/types.ts'
import type { Env } from './env.ts'

const MAX_OUT = 2 * 1024 * 1024

export const pathKey = (env: Env) => Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'

/** Separador e junção de caminhos do sistema pedido (os testes simulam um sistema em outro). */
const caminhosDo = (os: OS) => (os === 'win' ? win32 : posix)

// Apps abertos pelo Finder ou pelo menu Iniciar não herdam o PATH do terminal. Pede ao shell de login.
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

// Junta o PATH do shell, o do processo e as pastas onde instaladores costumam colocar programas.
export function buildPath({ os, home, env, loginPath = null, more = [] }: { os: OS; home: string; env: Env; loginPath?: string | null; more?: string[] }) {
  const { delimiter, join } = caminhosDo(os)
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

// Procura um programa no PATH, como o "which".
export function which(cmd: string, { os, path }: { os: OS; path: string }): string | null {
  const { delimiter, isAbsolute, join } = caminhosDo(os)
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

// No Windows, programas do npm são arquivos .cmd, que o Node não roda sem shell.
// Lê o .cmd para achar o script e roda com o node, sem shell e sem problema de aspas.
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

/** Caracteres que o cmd.exe trata como comando ou expande, mesmo entre aspas: não há escape confiável. */
export const inseguroNoCmd = (a: string) => /["%&|<>^!\r\n]/.test(a)

// Aspas para o cmd.exe quando não tem outro jeito.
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

/** Depois do SIGTERM, quanto esperar antes do SIGKILL (e de largar um processo que não fecha a saída). */
const CARENCIA_MS = 3000

export function createExec({ os, env, home, path, carenciaMs = CARENCIA_MS }: { os: OS; env: Env; home: string; path?: string; carenciaMs?: number }) {
  let PATH = path || buildPath({ os, home, env })
  // Cada processo guarda a tarefa da fila que o abriu (o passo fn também): cancelar mata só os dela.
  const children = new Map<ChildProcess, string | undefined>()
  // SIGKILL agendado por processo: sai da fila quando o grupo já não existe.
  const abates = new Map<ChildProcess, ReturnType<typeof setTimeout>>()
  const grupoAtual = new AsyncLocalStorage<string>()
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
      if (os === 'win') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      else {
        process.kill(-(child.pid || 0), 'SIGTERM')
        // Quem ignora o SIGTERM leva SIGKILL no grupo inteiro.
        const pid = child.pid || 0
        if (abates.has(child)) return
        const t = setTimeout(() => {
          abates.delete(child)
          try {
            process.kill(-pid, 'SIGKILL')
          } catch {
            // já terminou
          }
        }, carenciaMs)
        t.unref()
        abates.set(child, t)
      }
    } catch {
      try {
        child.kill('SIGTERM')
      } catch {
        // já terminou
      }
    }
  }

  // Roda e junta a saída. onData recebe cada pedaço de texto (para o log ao vivo).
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
          // Um neto pode continuar escrevendo: depois do fim ninguém mais ouve a saída.
          child.stdout?.removeAllListeners('data')
          child.stderr?.removeAllListeners('data')
          child.stdout?.destroy()
          child.stderr?.destroy()
          // Grupo já vazio: o SIGKILL agendado não tem mais o que matar (e o pgid poderia ser de outro).
          const t = abates.get(child)
          if (t) {
            let vivo = true
            try {
              process.kill(-(child.pid || 0), 0)
            } catch {
              vivo = false
            }
            if (!vivo) {
              clearTimeout(t)
              abates.delete(child)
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
      children.set(c, grupoAtual.getStore())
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
      // Um neto que herdou a saída pode segurar o 'close' para sempre: depois de 'exit' só espera um pouco.
      c.on('exit', (code, signal) => setTimeout(() => finish({ code, signal }), carenciaMs).unref())
      if (input != null) c.stdin?.end(input)
      else c.stdin?.end()
    })
  }

  // Programa conhecido (claude, git, npm...): procura no PATH e roda sem shell.
  async function tool(cmd: string, args: string[] = [], opts: RunOptions = {}): Promise<RunResult> {
    const r = resolve(cmd)
    if (!r) return { code: null, out: '', err: '', missing: true }
    // Pelo cmd.exe um argumento com & | % " vira comando: não roda, e quem chamou usa o caminho pelos arquivos.
    if (r.shell && args.some(inseguroNoCmd)) return { code: null, out: '', err: 'argumento inseguro para o cmd.exe / unsafe argument for cmd.exe', missing: true }
    if (r.shell) return spawnCapture([winQuote(r.file), ...args.map(winQuote)].join(' '), [], { ...opts, shell: true })
    return spawnCapture(r.file, [...r.pre, ...args], opts)
  }

  // Linha de comando do catálogo. No Windows vai pelo cmd.exe; no Mac e Linux, pelo bash.
  const shellCmd = (line: string, opts: RunOptions = {}) => spawnCapture(line, [], { ...opts, shell: os === 'win' ? true : existsSync('/bin/bash') ? '/bin/bash' : true })

  // Depois de instalar Git, Node ou uv, o PATH muda. No Windows ele fica no registro; no Mac e Linux, no shell.
  async function refreshPath() {
    if (os === 'win') {
      const r = await spawnCapture('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { timeout: 15000 })
      const more = r.code === 0 && r.out ? r.out.trim().split(';').filter(Boolean) : []
      PATH = buildPath({ os, home, env, loginPath: null, more: [...more, ...PATH.split(caminhosDo(os).delimiter)] })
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
    /** Tudo o que for aberto dentro de fn (inclusive depois de await) fica marcado com o grupo. */
    comGrupo: <T>(grupo: string, fn: () => T): T => grupoAtual.run(grupo, fn),
    /** Mata só os processos abertos com o grupo; os de fora seguem. */
    matarGrupo(grupo: string) {
      for (const [c, g] of children) if (g === grupo) kill(c)
    },
  }
}

/** O que as outras partes precisam do executor (os testes passam um falso). */
export type ExecLike = Pick<Exec, 'has' | 'which' | 'tool' | 'shell' | 'killAll'> & Partial<Pick<Exec, 'refreshPath' | 'comGrupo' | 'matarGrupo'>>
