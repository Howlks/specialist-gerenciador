// Google account vault: the refresh token stays in a file that only the user reads (permission 600),
// inside their folder, as gh and gcloud do. The scope is only the app's hidden folder on Drive.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import type { Vault } from '@specialist-agent/sync/node'
import { writeText } from '../files.ts'

export function createVault(file: string): Vault {
  async function gravar(v: string | null) {
    if (v === null) {
      apagar(file)
      return
    }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    // Temporary file and rename, with mode 600 on every write (a file left with another mode is fixed too). On Windows
    // the mode does not apply: the home folder is already only the user's.
    writeText(file, v, { mode: 0o600 })
  }

  async function ler() {
    if (!existsSync(file)) return null
    try {
      return readFileSync(file, 'utf8') || null
    } catch {
      return null
    }
  }

  return { ler, gravar }
}
