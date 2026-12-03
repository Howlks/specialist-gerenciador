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

/** Short error message, without a stack. */
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300)

/** Like errorText, but without the home folder path (becomes "~"): file errors carry the full path. */
export function errorTextWithoutPath(e: unknown, homes: (string | undefined)[] = [process.env.SA_HOME, homedir()]): string {
  let t = errorText(e)
  for (const h of homes) if (h && h.length > 1) t = t.split(h).join('~').split(h.replace(/\\/g, '/')).join('~')
  return t
}
