// Cópia local do perfil e o id deste computador, na pasta de dados do app.
import { join } from 'node:path'
import { normalizarPerfil, novoIdDispositivo, perfilVazio, type Perfil } from '@specialist-agent/sync/perfil'
import { readJson, writeJson } from '../files.ts'

export function createLocalProfile(dir: string) {
  const perfilFile = join(dir, 'perfil.json')
  const deviceFile = join(dir, 'dispositivo.json')
  return {
    read: (): Perfil => {
      const raw = readJson<unknown>(perfilFile, null)
      return raw ? normalizarPerfil(raw) : perfilVazio()
    },
    write: (p: Perfil) => writeJson(perfilFile, p),
    clear: () => writeJson(perfilFile, perfilVazio()),
    /** Id aleatório criado no primeiro uso; o mesmo para sempre neste computador. */
    deviceId(): string {
      const saved = readJson<{ id?: string } | null>(deviceFile, null)?.id
      if (saved && /^[A-Za-z0-9_-]{6,64}$/.test(saved)) return saved
      const id = novoIdDispositivo()
      writeJson(deviceFile, { id })
      return id
    },
  }
}

export type LocalProfile = ReturnType<typeof createLocalProfile>
