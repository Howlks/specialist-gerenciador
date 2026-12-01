// Agent log in JSON, one line per event, in ~/.specialist-agent/logs/agente.log (rotates at 1 MB).
// Never logs the secret code, account tokens nor the content of the user's files.
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const LIMITE = 1024 * 1024

export type Nivel = 'info' | 'aviso' | 'erro'
export type Log = Record<Nivel, (mensagem: string, extra?: Record<string, unknown>) => void>

export function criarLog({ dir, console: noConsole = false, agora = () => new Date() }: { dir: string | null; console?: boolean; agora?: () => Date }): Log {
  const arquivo = dir ? join(dir, 'agente.log') : null
  let pronto = false

  function gravar(nivel: Nivel, mensagem: string, extra?: Record<string, unknown>) {
    const linha = JSON.stringify({ ts: agora().toISOString(), nivel, servico: 'specialist-agent', pid: process.pid, mensagem, ...extra }) + '\n'
    if (noConsole) process.stderr.write(linha)
    if (!arquivo) return
    try {
      if (!pronto) {
        mkdirSync(dir!, { recursive: true })
        pronto = true
      }
      try {
        if (statSync(arquivo).size > LIMITE) renameSync(arquivo, arquivo + '.1')
      } catch {
        // first log entry
      }
      appendFileSync(arquivo, linha, { mode: 0o600 })
    } catch {
      // no disk: the agent keeps working
    }
  }

  return { info: (m, e) => gravar('info', m, e), aviso: (m, e) => gravar('aviso', m, e), erro: (m, e) => gravar('erro', m, e) }
}

/** Short error message, without a stack. */
export const textoErro = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300)

/** Like textoErro, but without the home folder path (becomes "~"): file errors carry the full path. */
export function textoErroSemCaminho(e: unknown, homes: (string | undefined)[] = [process.env.SA_HOME, homedir()]): string {
  let t = textoErro(e)
  for (const h of homes) if (h && h.length > 1) t = t.split(h).join('~').split(h.replace(/\\/g, '/')).join('~')
  return t
}
