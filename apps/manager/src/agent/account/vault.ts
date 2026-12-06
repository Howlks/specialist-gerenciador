// Google account vault: the refresh token stays in a file that only the user reads (permission 600),
// inside their folder, as gh and gcloud do. The scope is only the app's hidden folder on Drive.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { remove } from 'specialist-context'
import type { Vault } from '@specialist-agent/sync/node'
import { writeText } from '../files.ts'

export function createVault(file: string): Vault {
  async function write(v: string | null) {
    if (v === null) {
      remove(file)
      return
    }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    // Temporary file and rename, with mode 600 on every write (a file left with another mode is fixed too). On Windows
    // the mode does not apply: the home folder is already only the user's.
    writeText(file, v, { mode: 0o600 })
  }

  /**
   * Null only when there is no vault (or it is empty). A file that is there but cannot be read (EBUSY, EPERM) throws:
   * the sign-in reads it as nobody signed in, and the account does not take it for a session Google ended (R19).
   */
  async function read() {
    if (!existsSync(file)) return null
    return readFileSync(file, 'utf8') || null
  }

  return { read, write }
}
