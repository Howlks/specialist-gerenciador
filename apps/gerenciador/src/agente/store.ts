// Ajustes do app e registro do que foi instalado ou marcado como "já tenho".
import type { Registry, Settings } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

export const DEFAULT_SETTINGS: Settings = { lang: 'auto', theme: 'auto', base: '', autoCheck: true, notify: true, autoUpdate: false, lastCheck: null, placa: null }

export type SettingsStore = ReturnType<typeof createSettings>

export function createSettings(ctx: Pick<Ctx, 'settingsFile'>) {
  let s: Settings = { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(ctx.settingsFile, {}) }
  return {
    get: (): Settings => ({ ...s }),
    set(patch: Partial<Settings> | null | undefined): Settings {
      const allowed = Object.keys(DEFAULT_SETTINGS)
      const next: Record<string, unknown> = { ...s }
      for (const [k, v] of Object.entries(patch || {})) if (allowed.includes(k)) next[k] = v
      s = next as unknown as Settings
      if (!['auto', 'pt', 'en'].includes(s.lang)) s.lang = 'auto'
      if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto'
      writeJson(ctx.settingsFile, s)
      return { ...s }
    },
  }
}

export type RegistryStore = ReturnType<typeof createRegistry>

export function createRegistry(ctx: Pick<Ctx, 'registryFile'>) {
  const load = (): Registry => readJson<Registry | null>(ctx.registryFile, null) || { versao: 1, items: {} }
  let r = load()
  const save = () => writeJson(ctx.registryFile, r)
  return {
    get: () => r,
    mark(id: string, via = 'mark') {
      r.items[id] = { at: new Date().toISOString(), via }
      save()
    },
    unmark(id: string | null | undefined) {
      if (id && r.items[id]) {
        delete r.items[id]
        save()
      }
    },
    reload() {
      r = load()
      return r
    },
  }
}
