// Google account vault: the refresh token stays in a file that only the user reads (permission 600),
// inside their folder, as gh and gcloud do. The scope is only the app's hidden folder on Drive.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import type { Vault } from '@specialist-agent/sync/node'

export function createVault(file: string): Vault {
  async function gravar(v: string | null) {
    if (v === null) {
      apagar(file)
      return
    }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(file, v, { mode: 0o600 })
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
