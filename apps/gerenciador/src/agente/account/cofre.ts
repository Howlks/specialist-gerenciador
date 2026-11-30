// Cofre da conta Google: o refresh token fica num arquivo que só o próprio usuário lê (permissão 600),
// dentro da pasta dele, como fazem o gh e o gcloud. O escopo é só a pasta oculta do app no Drive.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Cofre } from '@specialist-agent/sync/node'

export function createCofre(file: string): Cofre {
  async function gravar(v: string | null) {
    if (v === null) {
      // unlinkSync, não rmSync: o rmSync do Node 24.3 não apaga caminho com acento e não dá erro.
      try {
        unlinkSync(file)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      }
      if (existsSync(file)) throw new Error(`o cofre continua em ${file}`)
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
