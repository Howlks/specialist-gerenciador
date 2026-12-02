// The user's profile: what they chose in My setup and what is installed on each computer.
// It lives in a JSON file in the app's hidden folder in their Google Drive (appDataFolder). Nothing goes through a server of ours.
// The merge is done item by item and the last change wins, so site and app can save in any order.

export const PROFILE_VERSION = 1
export type OperatingSystem = 'win' | 'mac' | 'linux'
export type Language = 'pt' | 'en'

/** A My setup choice. `on: false` marks that the item left, so the removal applies on the other devices. */
export interface Choice {
  on: boolean
  em: string
}

/** An item installed on a computer, as the app sees it. */
export interface InstalledItem {
  /** Stable key on the device, the same one the app uses (for example `plugin:nome@marketplace`). */
  chave: string
  nome: string
  /** plugin, skill, mcp, mod, app... */
  tipo: string
  /** Id in the catalog, when the item is known. */
  itemId?: string
  versao?: string
  ativo: boolean
}

/** Summary of the computer so the site knows what fits on it. */
export interface PcSummary {
  marca?: string
  gpu?: string
  vram?: number
  ram?: number
}

export interface Device {
  /** Random, created on the first use of the app. */
  id: string
  /** Name of the computer, like "PC de casa". */
  nome: string
  so: OperatingSystem
  /** App version on that computer. */
  app?: string
  pc?: PcSummary
  vistoEm: string
  instalados: Record<string, InstalledItem>
}

/** A skill prepared for Claude.ai on the app's "Na web" screen. */
export interface WebUpload {
  nome: string
  itemId?: string
  on: boolean
  em: string
}

export interface Profile {
  versao: typeof PROFILE_VERSION
  atualizadoEm: string
  /** itemId -> choice */
  escolhas: Record<string, Choice>
  /** device id -> device */
  dispositivos: Record<string, Device>
  /** `<item key>/<skill name>` -> upload. Old records keyed only by the skill name are dropped on read. */
  web: Record<string, WebUpload>
  idioma?: { valor: Language; em: string }
}

// Limits so a strange file in Drive does not lock up the site or the app.
export const LIMITS = { escolhas: 3000, dispositivos: 24, instalados: 3000, web: 600, texto: 200 } as const
/** Removal marks older than this go away in the cleanup. */
export const REMOVAL_MARK_DAYS = 120

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const OPERATING_SYSTEMS: readonly OperatingSystem[] = ['win', 'mac', 'linux']
const EPOCH = '1970-01-01T00:00:00.000Z'

const iso = (now: Date = new Date()) => now.toISOString()
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown, max: number = LIMITS.texto): string | undefined =>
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
  return { versao: PROFILE_VERSION, atualizadoEm: iso(now), escolhas: {}, dispositivos: {}, web: {} }
}

function normalizeInstalled(key: string, x: unknown): InstalledItem | null {
  if (!isObject(x)) return null
  const nome = text(x.nome)
  const tipo = text(x.tipo, 24)
  if (!nome || !tipo) return null
  const item: InstalledItem = { chave: key.slice(0, LIMITS.texto), nome, tipo, ativo: x.ativo !== false }
  if (isValidId(x.itemId)) item.itemId = x.itemId
  const version = text(x.versao, 40)
  if (version) item.versao = version
  return item
}

function normalizePc(x: unknown): PcSummary | undefined {
  if (!isObject(x)) return undefined
  const pc: PcSummary = {}
  const brand = text(x.marca, 24)
  const gpu = text(x.gpu, 80)
  const vram = toNumber(x.vram)
  const ram = toNumber(x.ram)
  if (brand) pc.marca = brand
  if (gpu) pc.gpu = gpu
  if (vram !== undefined) pc.vram = vram
  if (ram !== undefined) pc.ram = ram
  return Object.keys(pc).length ? pc : undefined
}

function normalizeDevice(id: string, x: unknown): Device | null {
  if (!isObject(x) || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null
  const so = OPERATING_SYSTEMS.includes(x.so as OperatingSystem) ? (x.so as OperatingSystem) : null
  const vistoEm = parseDate(x.vistoEm)
  if (!so || !vistoEm) return null
  const instalados: Record<string, InstalledItem> = {}
  if (isObject(x.instalados)) {
    for (const [key, v] of Object.entries(x.instalados).slice(0, LIMITS.instalados)) {
      const item = normalizeInstalled(key, v)
      if (item) instalados[item.chave] = item
    }
  }
  const d: Device = { id, nome: text(x.nome, 60) || 'Computador', so, vistoEm, instalados }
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
  p.atualizadoEm = parseDate(raw.atualizadoEm) || EPOCH
  const cutoff = now.getTime() - REMOVAL_MARK_DAYS * 864e5
  if (isObject(raw.escolhas)) {
    for (const [id, v] of Object.entries(raw.escolhas).slice(0, LIMITS.escolhas)) {
      if (!isValidId(id) || !isObject(v)) continue
      const em = parseDate(v.em)
      if (!em) continue
      const on = v.on === true
      if (!on && Date.parse(em) < cutoff) continue
      p.escolhas[id] = { on, em }
    }
  }
  if (isObject(raw.dispositivos)) {
    for (const [id, v] of Object.entries(raw.dispositivos).slice(0, LIMITS.dispositivos)) {
      const d = normalizeDevice(id, v)
      if (d) p.dispositivos[id] = d
    }
  }
  if (isObject(raw.web)) {
    for (const [name, v] of Object.entries(raw.web).slice(0, LIMITS.web)) {
      // `<item key>/<skill name>`: a key without "/" is an old record, keyed only by the skill name.
      if (!isObject(v) || !text(name) || !name.includes('/')) continue
      const em = parseDate(v.em)
      if (!em) continue
      const on = v.on !== false
      if (!on && Date.parse(em) < cutoff) continue
      const upload: WebUpload = { nome: text(v.nome) || name.slice(0, LIMITS.texto), on, em }
      if (isValidId(v.itemId)) upload.itemId = v.itemId
      p.web[name.slice(0, LIMITS.texto)] = upload
    }
  }
  if (isObject(raw.idioma) && (raw.idioma.valor === 'pt' || raw.idioma.valor === 'en')) {
    const em = parseDate(raw.idioma.em)
    if (em) p.idioma = { valor: raw.idioma.valor, em }
  }
  return p
}

// Last change wins; on a tie, enabling beats disabling (the result does not depend on the order).
function winningChoice<T extends { on: boolean; em: string }>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b
  if (!b) return a
  if (isAfter(a.em, b.em)) return a
  if (isAfter(b.em, a.em)) return b
  if (a.on !== b.on) return a.on ? a : b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

function winningDevice(a: Device | undefined, b: Device | undefined): Device | undefined {
  if (!a) return b
  if (!b) return a
  if (isAfter(a.vistoEm, b.vistoEm)) return a
  if (isAfter(b.vistoEm, a.vistoEm)) return b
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
const byOnThenNewest = (a: { on: boolean; em: string }, b: { on: boolean; em: string }) =>
  Number(b.on) - Number(a.on) || Date.parse(b.em) - Date.parse(a.em)

/** Applies the count limits (R2) to a profile, so a write never goes past what a read accepts. */
export function capProfile(p: Profile): Profile {
  const escolhas = capMap(p.escolhas, LIMITS.escolhas, byOnThenNewest)
  const dispositivos = capMap(p.dispositivos, LIMITS.dispositivos, (a, b) => Date.parse(b.vistoEm) - Date.parse(a.vistoEm))
  const web = capMap(p.web, LIMITS.web, byOnThenNewest)
  if (escolhas === p.escolhas && dispositivos === p.dispositivos && web === p.web) return p
  return { ...p, escolhas, dispositivos, web }
}

/** Merges two profiles. It is commutative and idempotent: merge(a, b) equals merge(b, a). */
export function merge(a: Profile, b: Profile): Profile {
  const p: Profile = {
    versao: PROFILE_VERSION,
    atualizadoEm: latest(a.atualizadoEm, b.atualizadoEm),
    escolhas: mergeMap(a.escolhas, b.escolhas, winningChoice),
    dispositivos: mergeMap(a.dispositivos, b.dispositivos, winningDevice),
    web: mergeMap(a.web, b.web, winningChoice),
  }
  const language = winningLanguage(a.idioma, b.idioma)
  if (language) p.idioma = language
  return capProfile(p)
}

function winningLanguage(a: Profile['idioma'], b: Profile['idioma']): Profile['idioma'] {
  if (!a) return b
  if (!b) return a
  if (isAfter(a.em, b.em)) return a
  if (isAfter(b.em, a.em)) return b
  return a.valor >= b.valor ? a : b
}

// Every change goes through here, so the count limits also hold for what the device writes.
const touch = (p: Profile, now: Date): Profile => capProfile({ ...p, atualizadoEm: latest(p.atualizadoEm, iso(now)) })

/** Enables or disables My setup items. */
export function choose(p: Profile, itemIds: readonly string[], on: boolean, now: Date = new Date()): Profile {
  const escolhas = { ...p.escolhas }
  let changed = false
  for (const id of itemIds) {
    if (!isValidId(id)) continue
    if (escolhas[id]?.on === on) continue
    escolhas[id] = { on, em: iso(now) }
    changed = true
  }
  return changed ? touch({ ...p, escolhas }, now) : p
}

/** Applies the whole My setup list: what is on it stays enabled and the rest, disabled. */
export function withSetup(p: Profile, ids: readonly string[], now: Date = new Date()): Profile {
  const wanted = new Set(ids.filter(isValidId))
  const leaving = chosenIds(p).filter((id) => !wanted.has(id))
  return choose(choose(p, [...wanted], true, now), leaving, false, now)
}

/** Chosen ids, from oldest to newest (the order in which they entered the setup). */
export function chosenIds(p: Profile): string[] {
  return Object.entries(p.escolhas)
    .filter(([, e]) => e.on)
    .sort((a, b) => Date.parse(a[1].em) - Date.parse(b[1].em) || a[0].localeCompare(b[0]))
    .map(([id]) => id)
}

/** Writes (or replaces) the snapshot of a computer. */
export function saveDevice(p: Profile, d: Device, now: Date = new Date()): Profile {
  const clean = normalizeDevice(d.id, d)
  if (!clean) return p
  return touch({ ...p, dispositivos: { ...p.dispositivos, [clean.id]: clean } }, now)
}

/** Removes a computer from the profile (for example, a PC the user no longer uses). */
export function forgetDevice(p: Profile, id: string, now: Date = new Date()): Profile {
  if (!p.dispositivos[id]) return p
  const dispositivos = { ...p.dispositivos }
  delete dispositivos[id]
  return touch({ ...p, dispositivos }, now)
}

/** Marks a skill as uploaded to (or withdrawn from) Claude.ai. `name` is `<item key>/<skill name>`. */
export function saveWebUpload(p: Profile, name: string, upload: { itemId?: string; on: boolean }, now: Date = new Date()): Profile {
  const key = String(name || '').trim().slice(0, LIMITS.texto)
  if (!key.includes('/')) return p
  const current = p.web[key]
  if (current && current.on === upload.on && current.itemId === upload.itemId) return p
  const entry: WebUpload = { nome: key, on: upload.on, em: iso(now) }
  if (isValidId(upload.itemId)) entry.itemId = upload.itemId
  return touch({ ...p, web: { ...p.web, [key]: entry } }, now)
}

export function withLanguage(p: Profile, valor: Language, now: Date = new Date()): Profile {
  if (p.idioma?.valor === valor) return p
  return touch({ ...p, idioma: { valor, em: iso(now) } }, now)
}

/** On which computers each catalog item is installed. */
export function installedByItem(p: Profile): Map<string, Device[]> {
  const byItem = new Map<string, Device[]>()
  for (const d of Object.values(p.dispositivos)) {
    for (const item of Object.values(d.instalados)) {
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
  Object.values(p.dispositivos).sort((a, b) => Date.parse(b.vistoEm) - Date.parse(a.vistoEm))

/** Compares the content, ignoring the date of the last write. */
export function sameContent(a: Profile, b: Profile): boolean {
  const withoutDate = (p: Profile) => JSON.stringify({ ...sortKeys(p), atualizadoEm: '' })
  return withoutDate(a) === withoutDate(b)
}

function sortKeys(p: Profile): Profile {
  const sortRecord = <T>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)))
  return { ...p, escolhas: sortRecord(p.escolhas), dispositivos: sortRecord(p.dispositivos), web: sortRecord(p.web) }
}

/** Creates the id of a new computer. */
export function newDeviceId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(random(12), (b) => b.toString(16).padStart(2, '0')).join('')
}
