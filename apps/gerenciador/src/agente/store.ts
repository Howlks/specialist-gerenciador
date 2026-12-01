// Ajustes do app e registro do que foi instalado ou marcado como "já tenho".
import { type Overrides, applyOverrides } from '@specialist-agent/core/hardware'
import type { Registry, Settings } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

export const DEFAULT_SETTINGS: Settings = { lang: 'auto', theme: 'auto', base: '', autoCheck: true, notify: true, autoUpdate: false, lastCheck: null, placa: null }

/** O valor que cada ajuste aceita. Vale para o arquivo, para a janela e para o próprio agente. */
export const AJUSTE_VALIDO: Record<keyof Settings, (v: unknown) => boolean> = {
  lang: (v) => v === 'auto' || v === 'pt' || v === 'en',
  theme: (v) => v === 'auto' || v === 'light' || v === 'dark',
  base: (v) => typeof v === 'string' && v.length < 1000,
  autoCheck: (v) => typeof v === 'boolean',
  notify: (v) => typeof v === 'boolean',
  autoUpdate: (v) => typeof v === 'boolean',
  lastCheck: (v) => v === null || (typeof v === 'string' && v.length < 100),
  placa: (v) => v === null || placaValida(v),
}

/** Placa informada no Meu PC: só `gpu` e `vram`, com os valores que o --gpu e o --vram do terminal aceitam. */
function placaValida(v: unknown): boolean {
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

/** Só as chaves conhecidas com valor válido; o resto fica de fora. */
export function soAjustesValidos(patch: unknown, aceitas: readonly (keyof Settings)[] = Object.keys(AJUSTE_VALIDO) as (keyof Settings)[]): Partial<Settings> {
  const out: Record<string, unknown> = {}
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return out
  for (const [k, v] of Object.entries(patch)) if (aceitas.includes(k as keyof Settings) && Object.hasOwn(AJUSTE_VALIDO, k) && AJUSTE_VALIDO[k as keyof Settings](v)) out[k] = v
  return out as Partial<Settings>
}

export type SettingsStore = ReturnType<typeof createSettings>

export function createSettings(ctx: Pick<Ctx, 'settingsFile'>) {
  // O arquivo pode ter sido editado à mão: valor inválido volta ao padrão.
  let s: Settings = { ...DEFAULT_SETTINGS, ...soAjustesValidos(readJson<unknown>(ctx.settingsFile, {})) }
  return {
    get: (): Settings => ({ ...s }),
    set(patch: Partial<Settings> | null | undefined): Settings {
      s = { ...s, ...soAjustesValidos(patch) }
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
