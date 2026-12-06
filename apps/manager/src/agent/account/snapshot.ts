// The snapshot of this computer that goes into the profile: what is installed and a summary of the PC.
import { type Device, type InstalledItem, type Profile } from '@specialist-agent/sync/profile'
import { type Entry, type OS, type PC, isOtherAi } from '../../shared/types.ts'

/** With no change in what is installed, the "visto em" only moves every 12 hours (avoids writing to Drive for nothing). */
const REFRESH_SEEN = 12 * 3600e3

/** What is installed for the profile; Cursor and Codex stay out, like in the window's install (manager-across-ais.md R6). */
export function installedMap(entries: Entry[]): Record<string, InstalledItem> {
  const out: Record<string, InstalledItem> = {}
  for (const e of entries) {
    if (isOtherAi(e)) continue
    const item: InstalledItem = { chave: e.key, nome: e.name, tipo: e.kind, ativo: e.enabled !== false }
    if (e.itemId) item.itemId = e.itemId
    const version = e.version || e.commit?.slice(0, 7)
    if (version) item.versao = version
    out[e.key] = item
  }
  return out
}

export function pcSummary(pc: PC | null | undefined): Device['pc'] {
  if (!pc) return undefined
  const s: NonNullable<Device['pc']> = {}
  if (pc.brand) s.marca = pc.brand
  if (pc.name) s.gpu = pc.name
  if (pc.vram != null) s.vram = pc.vram
  if (pc.ram != null) s.ram = pc.ram
  return Object.keys(s).length ? s : undefined
}

interface DeviceInput {
  id: string
  name: string
  os: OS
  app: string
  /** null: no read of what is installed has succeeded yet; the list the profile has for this computer stays (google-account.md R18). */
  entries: Entry[] | null
  pc: PC | null | undefined
}

/** JSON with the keys in order, to compare without depending on the order in which the fields were built. */
const canon = (x: unknown): string =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canon((x as Record<string, unknown>)[k])).join(',') + '}'
    : JSON.stringify(x) ?? 'null'

const sameDevice = (a: Device, b: Device) => canon({ ...a, vistoEm: '' }) === canon({ ...b, vistoEm: '' })

export function deviceSnapshot(profile: Profile, d: DeviceInput, now = new Date()): Device {
  const before = profile.dispositivos[d.id]
  const installed = d.entries ? installedMap(d.entries) : before?.instalados || {}
  const snap: Device = { id: d.id, nome: d.name.slice(0, 60) || 'Computador', so: d.os, app: d.app, vistoEm: now.toISOString(), instalados: installed }
  const pc = pcSummary(d.pc) || before?.pc
  if (pc) snap.pc = pc
  if (before && sameDevice(before, snap) && now.getTime() - Date.parse(before.vistoEm) < REFRESH_SEEN) return before
  return snap
}

/**
 * My setup items that are not yet on this computer (and that the catalog knows). An item only in Cursor or Codex is
 * still missing: the install goes to Claude Code (manager-across-ais.md R6).
 */
export function chosenHere(chosen: string[], entries: Entry[], known: (id: string) => boolean): string[] {
  const have = new Set(entries.filter((e) => !isOtherAi(e)).map((e) => e.itemId).filter(Boolean))
  return chosen.filter((id) => !have.has(id) && known(id))
}
