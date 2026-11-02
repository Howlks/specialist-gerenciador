// Ajustes do app e registro do que foi instalado ou marcado como "já tenho".
import { readJson, writeJson } from './files.mjs'

export const DEFAULT_SETTINGS = { lang: 'auto', theme: 'auto', base: '', autoCheck: true, bridge: true, notify: true, lastCheck: null }

export function createSettings(ctx) {
  let s = { ...DEFAULT_SETTINGS, ...(readJson(ctx.settingsFile, {}) || {}) }
  return {
    get: () => ({ ...s }),
    set(patch) {
      const allowed = Object.keys(DEFAULT_SETTINGS)
      for (const [k, v] of Object.entries(patch || {})) if (allowed.includes(k)) s[k] = v
      if (!['auto', 'pt', 'en'].includes(s.lang)) s.lang = 'auto'
      if (!['auto', 'light', 'dark'].includes(s.theme)) s.theme = 'auto'
      writeJson(ctx.settingsFile, s)
      return { ...s }
    },
  }
}

export function createRegistry(ctx) {
  const load = () => readJson(ctx.registryFile, null) || { versao: 1, items: {} }
  let r = load()
  const save = () => writeJson(ctx.registryFile, r)
  return {
    get: () => r,
    mark(id, via = 'mark') {
      r.items[id] = { at: new Date().toISOString(), via }
      save()
    },
    unmark(id) {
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
