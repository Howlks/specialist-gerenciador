// Local copy of the profile and the id of this computer, in the app data folder.
import { join } from 'node:path'
import { normalizeProfile, newDeviceId, emptyProfile, type Profile } from '@specialist-agent/sync/profile'
import { readJson, writeJson } from '../files.ts'

export function createLocalProfile(dir: string) {
  const perfilFile = join(dir, 'perfil.json')
  const deviceFile = join(dir, 'dispositivo.json')
  return {
    read: (): Profile => {
      const raw = readJson<unknown>(perfilFile, null)
      return raw ? normalizeProfile(raw) : emptyProfile()
    },
    write: (p: Profile) => writeJson(perfilFile, p),
    clear: () => writeJson(perfilFile, emptyProfile()),
    /** Random id created on first use; the same forever on this computer. */
    deviceId(): string {
      const saved = readJson<{ id?: string } | null>(deviceFile, null)?.id
      if (saved && /^[A-Za-z0-9_-]{6,64}$/.test(saved)) return saved
      const id = newDeviceId()
      writeJson(deviceFile, { id })
      return id
    },
  }
}

export type LocalProfile = ReturnType<typeof createLocalProfile>
