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
export const TOKEN_GENERATION = 2

export interface AgentState {
  token: string
  generation?: number
  port?: number
  pid?: number
  version?: string
  startedAt?: string
}

/** Only the known keys with the right type: a key of another name or type (an older file, a hand edit) is left out. */
export function readState(file: string): AgentState | null {
  let e: Record<string, unknown>
  try {
    e = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
  if (!e || typeof e !== 'object' || typeof e.token !== 'string' || e.token.length < 32) return null
  const out: AgentState = { token: e.token }
  if (typeof e.generation === 'number') out.generation = e.generation
  if (typeof e.port === 'number') out.port = e.port
  if (typeof e.pid === 'number') out.pid = e.pid
  if (typeof e.version === 'string') out.version = e.version
  if (typeof e.startedAt === 'string') out.startedAt = e.startedAt
  return out
}

// Temporary file and rename: whoever reads it (the terminal, the connector) never gets a half-written file. On Windows the mode
// does not apply: the home folder is already only the user's.
function write(file: string, e: AgentState) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeText(file, JSON.stringify(e, null, 2) + '\n', { mode: 0o600 })
}

/** The secret code: created once (256 random bits) and stored. */
export function ensureToken(file: string): string {
  const current = readState(file)
  if (current && current.generation === TOKEN_GENERATION) return current.token
  const token = randomBytes(32).toString('base64url')
  write(file, { ...current, token, generation: TOKEN_GENERATION })
  return token
}

export function writeState(file: string, patch: Partial<AgentState>) {
  const current = readState(file)
  if (!current) return
  write(file, { ...current, ...patch })
}

/** On shutdown: removes the process from the file (if it is still this one). */
export function clearProcess(file: string, pid: number) {
  const current = readState(file)
  if (!current || current.pid !== pid) return
  const { pid: _p, startedAt: _s, ...rest } = current
  write(file, rest)
}

/** The agent lock file: only one agent per user. It sits next to agente.json and keeps the pid of whoever holds it. */
export const lockFile = (stateFile: string) => stateFile + '.lock'

/** Does the process still exist? On Windows, a process that has ended no longer counts, even while someone holds a handle to it. */
export const processAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: the process exists, it just is not ours
    return (e as NodeJS.ErrnoException)?.code === 'EPERM'
  }
}

/** The pid that holds the lock, if it is still alive (a lock from an agent that died does not count). */
export function lockOwner(stateFile: string): number | null {
  try {
    const pid = Number(readFileSync(lockFile(stateFile), 'utf8').trim())
    return Number.isInteger(pid) && pid > 0 && processAlive(pid) ? pid : null
  } catch {
    return null
  }
}

/**
 * Takes this user's agent lock. Returns null if it took it, or the pid of the agent that already has it.
 * Also applies when agente.json is unreadable: two agents of the same user never start together.
 */
export function takeLock(stateFile: string, pid: number): number | null {
  const file = lockFile(stateFile)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  for (let i = 0; i < 3; i++) {
    try {
      writeFileSync(file, String(pid), { flag: 'wx', mode: 0o600 })
      return null
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code !== 'EEXIST') throw e
    }
    const owner = lockOwner(stateFile)
    if (owner !== null && owner !== pid) return owner
    // Lock from an agent that died: removes it and tries again.
    try {
      unlinkSync(file)
    } catch {
      // another agent has just removed it
    }
  }
  return lockOwner(stateFile) ?? 0
}

/** Releases the lock, if it is still this process's. */
export function releaseLock(stateFile: string, pid: number) {
  try {
    if (Number(readFileSync(lockFile(stateFile), 'utf8').trim()) === pid) unlinkSync(lockFile(stateFile))
  } catch {
    // already gone
  }
}
