// Cofre da conta Google: o refresh token fica num arquivo que só o próprio usuário lê (permissão 600),
// dentro da pasta dele, como fazem o gh e o gcloud. O escopo é só a pasta oculta do app no Drive.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import type { Cofre } from '@specialist-agent/sync/node'

export function createCofre(file: string): Cofre {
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
