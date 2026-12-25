// App settings and registry of what was installed or marked as "já tenho".
import { isAbsolute } from 'node:path'
import { isContextWindow } from '@specialist-agent/core/context-window'
import { type Overrides, applyOverrides } from '@specialist-agent/core/hardware'
import { validDismissedTips } from '@specialist-agent/core/system-tips'
import type { Registry, Settings } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { fileStamp, readJson, writeJson } from './files.ts'

export const DEFAULT_SETTINGS: Settings = { lang: 'auto', theme: 'auto', base: '', autoCheck: true, notify: true, autoUpdate: false, lastCheck: null, reportedGpu: null, contextWindow: null, accountHintClosed: false, dismissedTips: [] }

/** The value each setting accepts. Applies to the file, to the window and to the agent itself. */
export const VALID_SETTING: Record<keyof Settings, (v: unknown) => boolean> = {
  lang: (v) => v === 'auto' || v === 'pt' || v === 'en',
  theme: (v) => v === 'auto' || v === 'light' || v === 'dark',
  // Empty (the default folder) or an absolute path: a relative one would depend on the folder the agent started in.
  base: (v) => typeof v === 'string' && v.length < 1000 && (v === '' || isAbsolute(v)),
  autoCheck: (v) => typeof v === 'boolean',
  notify: (v) => typeof v === 'boolean',
  autoUpdate: (v) => typeof v === 'boolean',
  lastCheck: (v) => v === null || (typeof v === 'string' && v.length < 100),
  reportedGpu: (v) => v === null || validGpu(v),
  // null follows the model's window; otherwise one of the windows of the table (usage.md R27).
  contextWindow: (v) => v === null || isContextWindow(v),
  accountHintClosed: (v) => typeof v === 'boolean',
  dismissedTips: validDismissedTips,
}

/** GPU entered in My PC: only `gpu` and `vram`, with the values that the terminal's --gpu and --vram accept. */
function validGpu(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const p = v as Record<string, unknown>
  if (!Object.keys(p).every((k) => k === 'gpu' || k === 'vram')) return false
  if (p.gpu !== undefined && (typeof p.gpu !== 'string' || p.gpu.length > 20)) return false
  if (p.vram !== undefined && typeof p.vram !== 'number') return false
  try {
    applyOverrides({ brand: '', vram: null, ram: null }, p as Overrides)
    return true
  } catch {
    return false
  }
}

/** Only the known keys with a valid value; the rest is left out. */
export function onlyValidSettings(patch: unknown, accepted: readonly (keyof Settings)[] = Object.keys(VALID_SETTING) as (keyof Settings)[]): Partial<Settings> {
  const out: Record<string, unknown> = {}
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return out
  for (const [k, v] of Object.entries(patch)) if (accepted.includes(k as keyof Settings) && Object.hasOwn(VALID_SETTING, k) && VALID_SETTING[k as keyof Settings](v)) out[k] = v
  return out as Partial<Settings>
}

export type SettingsStore = ReturnType<typeof createSettings>

export function createSettings(ctx: Pick<Ctx, 'settingsFile'>) {
  // The file may have been edited by hand: an invalid value goes back to the default.
  let s: Settings = { ...DEFAULT_SETTINGS, ...onlyValidSettings(readJson<unknown>(ctx.settingsFile, {})) }
  return {
    get: (): Settings => ({ ...s }),
    set(patch: Partial<Settings> | null | undefined): Settings {
      s = { ...s, ...onlyValidSettings(patch) }
      writeJson(ctx.settingsFile, s)
      return { ...s }
    },
  }
}

export type RegistryStore = ReturnType<typeof createRegistry>

export function createRegistry(ctx: Pick<Ctx, 'registryFile'>) {
  // Only a file of this format counts: another one (an older version's, a hand edit) starts the registry empty.
  const read = (): Registry | null => {
    const r = readJson<Partial<Registry> | null>(ctx.registryFile, null)
    return r?.version === 1 && r.items && typeof r.items === 'object' && !Array.isArray(r.items) ? (r as Registry) : null
  }
  const load = (): Registry => read() ?? { version: 1, items: {} }
  let stamp = fileStamp(ctx.registryFile)
  let r = load()
  const save = () => {
    writeJson(ctx.registryFile, r)
    stamp = fileStamp(ctx.registryFile)
  }
  /** Takes what the terminal wrote while the agent runs. A file that is missing or cannot be read leaves what is in memory. */
  const refresh = () => {
    const now = fileStamp(ctx.registryFile)
    if (!now || now === stamp) return
    const other = read()
    if (other) [r, stamp] = [other, now]
  }
  return {
    get: () => r,
    refresh,
    mark(id: string, via = 'mark') {
      refresh()
      r.items[id] = { at: new Date().toISOString(), via }
      save()
    },
    unmark(id: string | null | undefined) {
      refresh()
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
