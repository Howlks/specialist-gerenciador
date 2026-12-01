// Checks on the computer whether a prerequisite is installed (Node only).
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

/** true = has it, false = missing, null = cannot check. */
export function hasPrereq(id: string, os: OS): boolean | null {
  if (id === 'espeak' && os === 'win') return existsSync(join(process.env.ProgramFiles || 'C:\\Program Files', 'eSpeak NG'))
  if (id === 'git' && os === 'mac') {
    // On the Mac, /usr/bin/git exists even without the tools installed.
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
