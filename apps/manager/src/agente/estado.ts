// The agent file (~/.specialist-agent/agente.json): the session secret code, the port and the process.
// Only the user reads it (permission 600). Whoever can read this file is already the user themselves on the computer.
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { writeText } from './files.ts'

/**
 * The secret code generation. It goes up when what is derived from it changes (the window cookie became
 * derived from the code): the old code is replaced the first time the new agent starts.
 */
export const GERACAO_DO_TOKEN = 2

export interface EstadoAgente {
  token: string
  geracao?: number
  porta?: number
  pid?: number
  versao?: string
  iniciadoEm?: string
}

export function lerEstado(arquivo: string): EstadoAgente | null {
  try {
    const e = JSON.parse(readFileSync(arquivo, 'utf8')) as EstadoAgente
    return typeof e?.token === 'string' && e.token.length >= 32 ? e : null
  } catch {
    return null
  }
}

// Temporary file and rename: whoever reads it (the terminal, the connector) never gets a half-written file. On Windows the mode
// does not apply: the home folder is already only the user's.
function gravar(arquivo: string, e: EstadoAgente) {
  mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
  writeText(arquivo, JSON.stringify(e, null, 2) + '\n', { mode: 0o600 })
}

/** The secret code: created once (256 random bits) and stored. */
export function garantirToken(arquivo: string): string {
  const atual = lerEstado(arquivo)
  if (atual && atual.geracao === GERACAO_DO_TOKEN) return atual.token
  const token = randomBytes(32).toString('base64url')
  gravar(arquivo, { ...atual, token, geracao: GERACAO_DO_TOKEN })
  return token
}

export function gravarEstado(arquivo: string, patch: Partial<EstadoAgente>) {
  const atual = lerEstado(arquivo)
  if (!atual) return
  gravar(arquivo, { ...atual, ...patch })
}

/** On shutdown: removes the process from the file (if it is still this one). */
export function limparProcesso(arquivo: string, pid: number) {
  const atual = lerEstado(arquivo)
  if (!atual || atual.pid !== pid) return
  const { pid: _p, iniciadoEm: _i, ...resto } = atual
  gravar(arquivo, resto)
}

/** The agent lock file: only one agent per user. It sits next to agente.json and keeps the pid of whoever holds it. */
export const arquivoDaTrava = (arquivoEstado: string) => arquivoEstado + '.lock'

const vivo = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: the process exists, it just is not ours
    return (e as NodeJS.ErrnoException)?.code === 'EPERM'
  }
}

/** The pid that holds the lock, if it is still alive (a lock from an agent that died does not count). */
export function donoDaTrava(arquivoEstado: string): number | null {
  try {
    const pid = Number(readFileSync(arquivoDaTrava(arquivoEstado), 'utf8').trim())
    return Number.isInteger(pid) && pid > 0 && vivo(pid) ? pid : null
  } catch {
    return null
  }
}

/**
 * Takes this user's agent lock. Returns null if it took it, or the pid of the agent that already has it.
 * Also applies when agente.json is unreadable: two agents of the same user never start together.
 */
export function pegarTrava(arquivoEstado: string, pid: number): number | null {
  const arquivo = arquivoDaTrava(arquivoEstado)
  mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
  for (let i = 0; i < 3; i++) {
    try {
      writeFileSync(arquivo, String(pid), { flag: 'wx', mode: 0o600 })
      return null
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code !== 'EEXIST') throw e
    }
    const dono = donoDaTrava(arquivoEstado)
    if (dono !== null && dono !== pid) return dono
    // Lock from an agent that died: removes it and tries again.
    try {
      unlinkSync(arquivo)
    } catch {
      // another agent has just removed it
    }
  }
  return donoDaTrava(arquivoEstado) ?? 0
}

/** Releases the lock, if it is still this process's. */
export function soltarTrava(arquivoEstado: string, pid: number) {
  try {
    if (Number(readFileSync(arquivoDaTrava(arquivoEstado), 'utf8').trim()) === pid) unlinkSync(arquivoDaTrava(arquivoEstado))
  } catch {
    // already gone
  }
}
