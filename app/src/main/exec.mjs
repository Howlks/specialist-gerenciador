// Roda programas sem travar a janela: PATH completo, saída em tempo real e cancelamento.
import { spawn, execFile } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { delimiter, dirname, join, isAbsolute } from 'node:path'

const MAX_OUT = 2 * 1024 * 1024

export const pathKey = (env) => Object.keys(env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'

// Apps abertos pelo Finder ou pelo menu Iniciar não herdam o PATH do terminal. Pede ao shell de login.
export function loginShellPath(os, env, timeout = 5000) {
  if (os === 'win') return Promise.resolve(null)
  const shell = env.SHELL || (os === 'mac' ? '/bin/zsh' : '/bin/bash')
  return new Promise((resolve) => {
    try {
      execFile(shell, ['-ilc', 'printf "__SA__%s__SA__" "$PATH"'], { timeout, env }, (_err, out) => {
        const m = /__SA__(.*?)__SA__/s.exec(String(out || ''))
        resolve(m ? m[1] : null)
      })
    } catch {
      resolve(null)
    }
  })
}

// Junta o PATH do shell, o do processo e as pastas onde instaladores costumam colocar programas.
export function buildPath({ os, home, env, loginPath = null, more = [] }) {
  const parts = []
  const add = (p) => {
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

const isFile = (p) => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

// Procura um programa no PATH, como o "which".
export function which(cmd, { os, path }) {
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

// No Windows, programas do npm são arquivos .cmd, que o Node não roda sem shell.
// Lê o .cmd para achar o script e roda com o node, sem shell e sem problema de aspas.
export function nodeShim(cmdFile, { os, path }) {
  try {
    const text = readFileSync(cmdFile, 'utf8')
    const m = /"%(?:~)?dp0%\\([^"]+\.(?:js|cjs|mjs))"/i.exec(text)
    if (!m) return null
    const script = join(dirname(cmdFile), m[1])
    const local = join(dirname(cmdFile), 'node.exe')
    const node = existsSync(local) ? local : which('node', { os, path })
    return node && existsSync(script) ? { file: node, pre: [script] } : null
  } catch {
    return null
  }
}

// Aspas para o cmd.exe quando não tem outro jeito.
export const winQuote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : '"' + String(a).replace(/"/g, '\\"') + '"')

export function createExec({ os, env, home, path }) {
  let PATH = path || buildPath({ os, home, env })
  const children = new Set()
  const fullEnv = () => ({ ...env, [pathKey(env)]: PATH, FORCE_COLOR: '0', NO_COLOR: '1', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' })

  function resolve(cmd) {
    const found = which(cmd, { os, path: PATH })
    if (!found) return null
    if (os === 'win' && /\.(cmd|bat)$/i.test(found)) return nodeShim(found, { os, path: PATH }) || { file: found, pre: [], shell: true }
    return { file: found, pre: [] }
  }

  // Roda e junta a saída. onData recebe cada pedaço de texto (para o log ao vivo).
  function spawnCapture(file, args, { cwd, timeout = 0, onData, shell = false, input } = {}) {
    return new Promise((done) => {
      let out = ''
      let err = ''
      let finished = false
      let child
      const finish = (r) => {
        if (finished) return
        finished = true
        clearTimeout(timer)
        if (child) children.delete(child)
        done({ out, err, ...r })
      }
      try {
        child = spawn(file, args, { cwd, env: fullEnv(), shell, windowsHide: true, detached: os !== 'win' })
      } catch (e) {
        return finish({ code: null, error: e.code || e.message, missing: e.code === 'ENOENT' })
      }
      children.add(child)
      const timer = timeout ? setTimeout(() => kill(child), timeout) : null
      const take = (which) => (buf) => {
        const s = buf.toString('utf8')
        if (which === 'out' && out.length < MAX_OUT) out += s
        if (which === 'err' && err.length < MAX_OUT) err += s
        if (onData) onData(s, which)
      }
      child.stdout.on('data', take('out'))
      child.stderr.on('data', take('err'))
      child.on('error', (e) => finish({ code: null, error: e.code || e.message, missing: e.code === 'ENOENT' }))
      child.on('close', (code, signal) => finish({ code, signal }))
      if (input != null) child.stdin.end(input)
      else child.stdin.end()
    })
  }

  // Programa conhecido (claude, git, npm...): procura no PATH e roda sem shell.
  async function tool(cmd, args = [], opts = {}) {
    const r = resolve(cmd)
    if (!r) return { code: null, out: '', err: '', missing: true }
    if (r.shell) return spawnCapture([winQuote(r.file), ...args.map(winQuote)].join(' '), [], { ...opts, shell: true })
    return spawnCapture(r.file, [...r.pre, ...args], opts)
  }

  // Linha de comando do catálogo. No Windows vai pelo cmd.exe; no Mac e Linux, pelo bash.
  function shellCmd(line, opts = {}) {
    return spawnCapture(line, [], { ...opts, shell: os === 'win' ? true : existsSync('/bin/bash') ? '/bin/bash' : true })
  }

  function kill(child) {
    if (!child || child.exitCode !== null) return
    try {
      if (os === 'win') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      else process.kill(-child.pid, 'SIGTERM')
    } catch {
      try {
        child.kill('SIGTERM')
      } catch {}
    }
  }

  // Depois de instalar Git, Node ou uv, o PATH muda. No Windows ele fica no registro; no Mac e Linux, no shell.
  async function refreshPath() {
    let more = []
    if (os === 'win') {
      const r = await spawnCapture('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { timeout: 15000 })
      if (r.code === 0 && r.out) more = r.out.trim().split(';').filter(Boolean)
      PATH = buildPath({ os, home, env, loginPath: null, more: [...more, ...PATH.split(delimiter)] })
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
    setPath(p) {
      PATH = p
    },
    has: (cmd) => !!which(cmd, { os, path: PATH }),
    which: (cmd) => which(cmd, { os, path: PATH }),
    run: spawnCapture,
    tool,
    shell: shellCmd,
    killAll() {
      for (const c of children) kill(c)
    },
  }
}
