// Confere no computador se um pré-requisito está instalado (só no Node).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PRE_BIN } from '../prereqs.ts'
import type { OS } from '../types.ts'

export function commandExists(cmd: string, os: OS): boolean {
  try {
    const r =
      os === 'win'
        ? spawnSync('where', [cmd], { stdio: 'ignore', windowsHide: true })
        : spawnSync('sh', ['-c', 'command -v "$1" >/dev/null 2>&1', 'sh', cmd], { stdio: 'ignore' })
    return r.status === 0
  } catch {
    return false
  }
}

/** true = tem, false = falta, null = não sei checar. */
export function hasPrereq(id: string, os: OS): boolean | null {
  if (id === 'espeak' && os === 'win') return existsSync(join(process.env.ProgramFiles || 'C:\\Program Files', 'eSpeak NG'))
  if (id === 'git' && os === 'mac') {
    // No Mac, /usr/bin/git existe mesmo sem as ferramentas instaladas.
    try {
      return spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0
    } catch {
      return false
    }
  }
  const bin = PRE_BIN[id]
  if (!bin) return null
  return commandExists(bin, os)
}
