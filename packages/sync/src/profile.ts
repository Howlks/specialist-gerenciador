// The user's profile: what they chose in My setup and what is installed on each computer.
// It lives in a JSON file in the app's hidden folder in their Google Drive (appDataFolder). Nothing goes through a server of ours.
// The merge is done item by item and the last change wins, so site and app can save in any order.

export const PROFILE_VERSION = 1
export type OperatingSystem = 'win' | 'mac' | 'linux'
export type Language = 'pt' | 'en'

/** A My setup choice. `on: false` marks that the item left, so the removal applies on the other devices. */
export interface Choice {
  on: boolean
  at: string
}

/** An item installed on a computer, as the app sees it. */
export interface InstalledItem {
  /** Stable key on the device, the same one the app uses (for example `plugin:nome@marketplace`). */
  key: string
  name: string
  /** plugin, skill, mcp, mod, app... */
  kind: string
  /** Id in the catalog, when the item is known. */
  itemId?: string
  version?: string
  enabled: boolean
}

/** Summary of the computer so the site knows what fits on it. */
export interface PcSummary {
  brand?: string
  gpu?: string
  vram?: number
  ram?: number
}

export interface Device {
  /** Random, created on the first use of the app. */
  id: string
  /** Name of the computer, like "PC de casa". */
  name: string
  os: OperatingSystem
  /** App version on that computer. */
  app?: string
  pc?: PcSummary
  seenAt: string
  installed: Record<string, InstalledItem>
}

/** A skill prepared for Claude.ai on the app's "Na web" screen. */
export interface WebUpload {
  name: string
  itemId?: string
  on: boolean
  at: string
}

export interface Profile {
  version: typeof PROFILE_VERSION
  updatedAt: string
  /** itemId -> choice */
  choices: Record<string, Choice>
  /** device id -> device */
  devices: Record<string, Device>
  /** `<item key>/<skill name>` -> upload. Old records keyed only by the skill name are dropped on read. */
  web: Record<string, WebUpload>
}

// Limits so a strange file in Drive does not lock up the site or the app.
export const LIMITS = { choices: 3000, devices: 24, installed: 3000, web: 600, text: 200 } as const
/** Removal marks older than this go away in the cleanup. */
export const REMOVAL_MARK_DAYS = 120

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const OPERATING_SYSTEMS: readonly OperatingSystem[] = ['win', 'mac', 'linux']
const EPOCH = '1970-01-01T00:00:00.000Z'

const iso = (now: Date = new Date()) => now.toISOString()
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown, max: number = LIMITS.text): string | undefined =>
  typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined
const parseDate = (x: unknown): string | undefined => {
  if (typeof x !== 'string') return undefined
  const t = Date.parse(x)
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined
}
const toNumber = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1e6 ? x : undefined)
const isAfter = (a: string, b: string) => Date.parse(a) > Date.parse(b)
const latest = (a: string, b: string) => (isAfter(b, a) ? b : a)

/** Checks whether a text is a catalog item id. */
export const isValidId = (id: unknown): id is string => typeof id === 'string' && ID_RE.test(id)

export function emptyProfile(now: Date = new Date()): Profile {
  return { version: PROFILE_VERSION, updatedAt: iso(now), choices: {}, devices: {}, web: {} }
}

function normalizeInstalled(key: string, x: unknown): InstalledItem | null {
  if (!isObject(x)) return null
  const name = text(x.name)
  const kind = text(x.kind, 24)
  if (!name || !kind) return null
  const item: InstalledItem = { key: key.slice(0, LIMITS.text), name, kind, enabled: x.enabled !== false }
  if (isValidId(x.itemId)) item.itemId = x.itemId
  const version = text(x.version, 40)
  if (version) item.version = version
  return item
}

function normalizePc(x: unknown): PcSummary | undefined {
  if (!isObject(x)) return undefined
  const pc: PcSummary = {}
  const brand = text(x.brand, 24)
  const gpu = text(x.gpu, 80)
  const vram = toNumber(x.vram)
  const ram = toNumber(x.ram)
  if (brand) pc.brand = brand
  if (gpu) pc.gpu = gpu
  if (vram !== undefined) pc.vram = vram
  if (ram !== undefined) pc.ram = ram
  return Object.keys(pc).length ? pc : undefined
}

function normalizeDevice(id: string, x: unknown): Device | null {
  if (!isObject(x) || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null
  const os = OPERATING_SYSTEMS.includes(x.os as OperatingSystem) ? (x.os as OperatingSystem) : null
  const seenAt = parseDate(x.seenAt)
  if (!os || !seenAt) return null
  const installed: Record<string, InstalledItem> = {}
  if (isObject(x.installed)) {
    for (const [key, v] of Object.entries(x.installed).slice(0, LIMITS.installed)) {
      const item = normalizeInstalled(key, v)
      if (item) installed[item.key] = item
    }
  }
  const d: Device = { id, name: text(x.name, 60) || 'Computador', os, seenAt, installed }
  const app = text(x.app, 40)
  if (app) d.app = app
  const pc = normalizePc(x.pc)
  if (pc) d.pc = pc
  return d
}

/**
 * Validates the JSON that came from Drive (or from anywhere) and returns a clean profile.
 * What does not fit is silently discarded: the file belongs to the user and may have been tampered with.
 */
export function normalizeProfile(raw: unknown, now: Date = new Date()): Profile {
  const p = emptyProfile(now)
  if (!isObject(raw)) return p
  p.updatedAt = parseDate(raw.updatedAt) || EPOCH
  const cutoff = now.getTime() - REMOVAL_MARK_DAYS * 864e5
  if (isObject(raw.choices)) {
    for (const [id, v] of Object.entries(raw.choices).slice(0, LIMITS.choices)) {
      if (!isValidId(id) || !isObject(v)) continue
      const at = parseDate(v.at)
      if (!at) continue
      const on = v.on === true
      if (!on && Date.parse(at) < cutoff) continue
      p.choices[id] = { on, at }
    }
  }
  if (isObject(raw.devices)) {
    for (const [id, v] of Object.entries(raw.devices).slice(0, LIMITS.devices)) {
      const d = normalizeDevice(id, v)
      if (d) p.devices[id] = d
    }
  }
  if (isObject(raw.web)) {
    for (const [name, v] of Object.entries(raw.web).slice(0, LIMITS.web)) {
      // `<item key>/<skill name>`: a key without "/" is an old record, keyed only by the skill name.
      if (!isObject(v) || !text(name) || !name.includes('/')) continue
      const at = parseDate(v.at)
      if (!at) continue
      const on = v.on !== false
      if (!on && Date.parse(at) < cutoff) continue
      const upload: WebUpload = { name: text(v.name) || name.slice(0, LIMITS.text), on, at }
      if (isValidId(v.itemId)) upload.itemId = v.itemId
      p.web[name.slice(0, LIMITS.text)] = upload
    }
  }
  return p
}

// Last change wins; on a tie, enabling beats disabling (the result does not depend on the order).
function winningChoice<T extends { on: boolean; at: string }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b
  if (!b) return a
  if (isAfter(a.at, b.at)) return a
  if (isAfter(b.at, a.at)) return b
  if (a.on !== b.on) return a.on ? a : b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

function winningDevice(a: Device | undefined, b: Device | undefined): Device | undefined {
  if (!a) return b
  if (!b) return a
  if (isAfter(a.seenAt, b.seenAt)) return a
  if (isAfter(b.seenAt, a.seenAt)) return b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

function mergeMap<T>(a: Record<string, T>, b: Record<string, T>, pickWinner: (x: T | undefined, y: T | undefined) => T | undefined) {
  const result: Record<string, T> = {}
  for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const v = pickWinner(a[key], b[key])
    if (v) result[key] = v
  }
  return result
}

// Keeps at most `max` entries of a map, ranked by `rank` (lower first) with the key as the tie-break,
// so the cut does not depend on the order of the keys and the merge stays commutative.
function capMap<T>(r: Record<string, T>, max: number, rank: (a: T, b: T) => number): Record<string, T> {
  const keys = Object.keys(r)
  if (keys.length <= max) return r
  const keep = new Set(keys.sort((x, y) => rank(r[x]!, r[y]!) || (x < y ? -1 : x > y ? 1 : 0)).slice(0, max))
  return Object.fromEntries(Object.entries(r).filter(([k]) => keep.has(k)))
}

// Enabled entries first, then the newest removal marks.
const byOnThenNewest = (a: { on: boolean; at: string }, b: { on: boolean; at: string }) =>
  Number(b.on) - Number(a.on) || Date.parse(b.at) - Date.parse(a.at)

/** Applies the count limits (R2) to a profile, so a write never goes past what a read accepts. */
export function capProfile(p: Profile): Profile {
  const choices = capMap(p.choices, LIMITS.choices, byOnThenNewest)
  const devices = capMap(p.devices, LIMITS.devices, (a, b) => Date.parse(b.seenAt) - Date.parse(a.seenAt))
  const web = capMap(p.web, LIMITS.web, byOnThenNewest)
  if (choices === p.choices && devices === p.devices && web === p.web) return p
  return { ...p, choices, devices, web }
}

/** Merges two profiles. It is commutative and idempotent: merge(a, b) equals merge(b, a). */
export function merge(a: Profile, b: Profile): Profile {
  return capProfile({
    version: PROFILE_VERSION,
    updatedAt: latest(a.updatedAt, b.updatedAt),
    choices: mergeMap(a.choices, b.choices, winningChoice),
    devices: mergeMap(a.devices, b.devices, winningDevice),
    web: mergeMap(a.web, b.web, winningChoice),
  })
}

// Every change goes through here, so the count limits also hold for what the device writes.
const touch = (p: Profile, now: Date): Profile => capProfile({ ...p, updatedAt: latest(p.updatedAt, iso(now)) })

/** Enables or disables My setup items. */
export function choose(p: Profile, itemIds: readonly string[], on: boolean, now: Date = new Date()): Profile {
  const choices = { ...p.choices }
  let changed = false
  for (const id of itemIds) {
    if (!isValidId(id)) continue
    if (choices[id]?.on === on) continue
    choices[id] = { on, at: iso(now) }
    changed = true
  }
  return changed ? touch({ ...p, choices }, now) : p
}

/** Applies the whole My setup list: what is on it stays enabled and the rest, disabled. */
export function withSetup(p: Profile, ids: readonly string[], now: Date = new Date()): Profile {
  const wanted = new Set(ids.filter(isValidId))
  const leaving = chosenIds(p).filter((id) => !wanted.has(id))
  return choose(choose(p, [...wanted], true, now), leaving, false, now)
}

/** Chosen ids, from oldest to newest (the order in which they entered the setup). */
export function chosenIds(p: Profile): string[] {
  return Object.entries(p.choices)
    .filter(([, e]) => e.on)
    .sort((a, b) => Date.parse(a[1].at) - Date.parse(b[1].at) || a[0].localeCompare(b[0]))
    .map(([id]) => id)
}

/** Writes (or replaces) the snapshot of a computer. */
export function saveDevice(p: Profile, d: Device, now: Date = new Date()): Profile {
  const clean = normalizeDevice(d.id, d)
  if (!clean) return p
  return touch({ ...p, devices: { ...p.devices, [clean.id]: clean } }, now)
}

/** Marks a skill as uploaded to (or withdrawn from) Claude.ai. `name` is `<item key>/<skill name>`. */
export function saveWebUpload(p: Profile, name: string, upload: { itemId?: string; on: boolean }, now: Date = new Date()): Profile {
  const key = String(name || '').trim().slice(0, LIMITS.text)
  if (!key.includes('/')) return p
  const current = p.web[key]
  if (current && current.on === upload.on && current.itemId === upload.itemId) return p
  const entry: WebUpload = { name: key, on: upload.on, at: iso(now) }
  if (isValidId(upload.itemId)) entry.itemId = upload.itemId
  return touch({ ...p, web: { ...p.web, [key]: entry } }, now)
}

/** On which computers each catalog item is installed. */
export function installedByItem(p: Profile): Map<string, Device[]> {
  const byItem = new Map<string, Device[]>()
  for (const d of Object.values(p.devices)) {
    for (const item of Object.values(d.installed)) {
      if (!item.itemId) continue
      const list = byItem.get(item.itemId) || []
      if (!list.includes(d)) list.push(d)
      byItem.set(item.itemId, list)
    }
  }
  return byItem
}

/** Computers from the most recent to the oldest. */
export const devices = (p: Profile): Device[] =>
  Object.values(p.devices).sort((a, b) => Date.parse(b.seenAt) - Date.parse(a.seenAt))

/** Compares the content, ignoring the date of the last write. */
export function sameContent(a: Profile, b: Profile): boolean {
  const withoutDate = (p: Profile) => JSON.stringify({ ...sortKeys(p), updatedAt: '' })
  return withoutDate(a) === withoutDate(b)
}

function sortKeys(p: Profile): Profile {
  const sortRecord = <T>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
  return { ...p, choices: sortRecord(p.choices), devices: sortRecord(p.devices), web: sortRecord(p.web) }
}

/** Creates the id of a new computer. */
export function newDeviceId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(random(12), (b) => b.toString(16).padStart(2, '0')).join('')
}
