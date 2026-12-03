// Agent log in JSON, one line per event, in ~/.specialist-agent/logs/agente.log (rotates at 1 MB).
// Never logs the secret code, account tokens nor the content of the user's files.
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const LIMIT = 1024 * 1024

export type Level = 'info' | 'aviso' | 'erro'
export type Log = Record<Level, (message: string, extra?: Record<string, unknown>) => void>

export function createLog({ dir, console: noConsole = false, agora = () => new Date() }: { dir: string | null; console?: boolean; agora?: () => Date }): Log {
  const file = dir ? join(dir, 'agente.log') : null
  let ready = false

  function write(nivel: Level, mensagem: string, extra?: Record<string, unknown>) {
    const line = JSON.stringify({ ts: agora().toISOString(), nivel, servico: 'specialist-agent', pid: process.pid, mensagem, ...extra }) + '\n'
    if (noConsole) process.stderr.write(line)
    if (!file) return
    try {
      if (!ready) {
        mkdirSync(dir!, { recursive: true })
        ready = true
      }
      try {
        if (statSync(file).size > LIMIT) renameSync(file, file + '.1')
      } catch {
        // first log entry
      }
      appendFileSync(file, line, { mode: 0o600 })
    } catch {
      // no disk: the agent keeps working
    }
  }

  return { info: (m, e) => write('info', m, e), aviso: (m, e) => write('aviso', m, e), erro: (m, e) => write('erro', m, e) }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Short error message, without a stack. */
export const errorText = (e: unknown) => message(e).slice(0, 300)

/** The folders that always leave the log as "~": the home folder, SA_HOME and Claude Code's (CLAUDE_CONFIG_DIR). */
const homeRoots = () => [process.env.SA_HOME, process.env.CLAUDE_CONFIG_DIR, homedir()]

/**
 * The piece of the text read that JSON.parse quotes in its message on Node 20 and newer (`Unexpected token 'a', "{"token":"ab"
 * is not valid JSON`, with `...` when it is cut). It may be a piece of a token or of a user's file.
 */
const JSON_PIECE = /(?:Unexpected token '[\s\S]{1,2}', )?(?:\.\.\.)?"[\s\S]*?"(?:\.\.\.)? is not valid JSON/g

/**
 * The error text for the log: the paths under the home folder, SA_HOME, CLAUDE_CONFIG_DIR and the `roots` (the base folder)
 * become "~", and the piece of a file that JSON.parse quotes becomes "JSON inválido". Both before the 300-character cut, so a
 * cut never leaves half of a path or of a piece.
 */
export function errorTextWithoutPath(e: unknown, roots: (string | undefined)[] = []): string {
  let t = message(e).replace(JSON_PIECE, 'JSON inválido')
  // The longest first: a root inside another (CLAUDE_CONFIG_DIR inside the home folder) is replaced whole.
  const all = [...roots, ...homeRoots()].filter((r): r is string => !!r && r.length > 1).sort((a, b) => b.length - a.length)
  for (const r of all) t = t.split(r).join('~').split(r.replace(/\\/g, '/')).join('~')
  return t.slice(0, 300)
}
