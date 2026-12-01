// The snapshot of this computer that goes into the profile: what is installed and a summary of the PC.
import { type Dispositivo, type Instalado, type Perfil } from '@specialist-agent/sync/perfil'
import type { Entry, OS, PC } from '../../shared/types.ts'

/** With no change in what is installed, the "visto em" only moves every 12 hours (avoids writing to Drive for nothing). */
const REFRESH_SEEN = 12 * 3600e3

export function installedMap(entries: Entry[]): Record<string, Instalado> {
  const out: Record<string, Instalado> = {}
  for (const e of entries) {
    const item: Instalado = { chave: e.key, nome: e.name, tipo: e.kind, ativo: e.enabled !== false }
    if (e.itemId) item.itemId = e.itemId
    const versao = e.version || e.commit?.slice(0, 7)
    if (versao) item.versao = versao
    out[e.key] = item
  }
  return out
}

export function pcSummary(pc: PC | null | undefined): Dispositivo['pc'] {
  if (!pc) return undefined
  const s: NonNullable<Dispositivo['pc']> = {}
  if (pc.brand) s.marca = pc.brand
  if (pc.name) s.gpu = pc.name
  if (pc.vram != null) s.vram = pc.vram
  if (pc.ram != null) s.ram = pc.ram
  return Object.keys(s).length ? s : undefined
}

interface DeviceInput {
  id: string
  nome: string
  os: OS
  app: string
  entries: Entry[]
  pc: PC | null | undefined
}

/** JSON with the keys in order, to compare without depending on the order in which the fields were built. */
const canon = (x: unknown): string =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canon((x as Record<string, unknown>)[k])).join(',') + '}'
    : JSON.stringify(x) ?? 'null'

const sameDevice = (a: Dispositivo, b: Dispositivo) => canon({ ...a, vistoEm: '' }) === canon({ ...b, vistoEm: '' })

export function deviceSnapshot(perfil: Perfil, d: DeviceInput, now = new Date()): Dispositivo {
  const snap: Dispositivo = { id: d.id, nome: d.nome.slice(0, 60) || 'Computador', so: d.os, app: d.app, vistoEm: now.toISOString(), instalados: installedMap(d.entries) }
  const pc = pcSummary(d.pc) || perfil.dispositivos[d.id]?.pc
  if (pc) snap.pc = pc
  const before = perfil.dispositivos[d.id]
  if (before && sameDevice(before, snap) && now.getTime() - Date.parse(before.vistoEm) < REFRESH_SEEN) return before
  return snap
}

/** My setup items that are not yet on this computer (and that the catalog knows). */
export function chosenHere(escolhidos: string[], entries: Entry[], known: (id: string) => boolean): string[] {
  const have = new Set(entries.map((e) => e.itemId).filter(Boolean))
  return escolhidos.filter((id) => !have.has(id) && known(id))
}
