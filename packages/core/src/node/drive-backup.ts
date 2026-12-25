// The library backup the manager keeps in the person's Drive (manager/drive-backup-and-export.md): what one copy carries,
// built from the library's own export with every secret and the home folder taken out, the check of a copy that comes
// back, and the restore through the library's import, which never replaces anything that is already here.
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { backupManifestFromDisk, backupManifestToDisk, claudePaths, readConfigJsonc, readJson, type Ai, type ImportResult, type LeftOutReason, type StoredItem } from 'specialist-context'
import { MAX_BACKUP_BYTES, MAX_BACKUP_ITEMS } from '../backup/copies.ts'
import { publicKeyOrders, publicProfiles, type PrivateCheck } from '../backup/private.ts'
import { cleanConnector, cleanStrings, connectorRuns, emptyFields, expandConnector, hasSecret, isSecretFileName, toTilde, type SecretReason } from '../backup/secrets.ts'
import { showHidden } from '../private-catalog.ts'
import type { ContextController } from './context-controller.ts'
import { readRegular } from './read-regular.ts'
import { andFolders, filesUnder, lostRecords, shownIds } from './same-name.ts'

export type BackupErrorCode = 'library' | 'too-big' | 'too-many' | 'invalid' | 'files' | 'partial'

/**
 * `library`: the library manifest cannot be read (nothing changed); `too-big`: above 20 MB; `too-many`: over 3,000 items; `invalid`: a copy that is
 * not one of ours; `files`: a file on this computer could not be read or written (a library file, the temporary
 * folder); `partial`: the restore stopped after items had already gone into the library.
 */
export class BackupError extends Error {
  readonly code: BackupErrorCode
  constructor(code: BackupErrorCode, message?: string) {
    super(message || code)
    this.name = 'BackupError'
    this.code = code
  }
}

export interface BackupComputer {
  id: string
  name: string
}

/** A connector whose secret values were taken out: the field names, never the values. */
export interface StrippedConnector {
  id: string
  ai: string
  fields: string[]
  /** Its place in the library, only when another item there has the same name: the id shown may change on another computer. */
  path?: string
}

/**
 * An item that stayed out, with the library's reason or the detector's; `private`: it comes from a private catalog;
 * `unknown`: its id is in no catalog of this computer. `profiles.json` comes with `ai: ""`.
 */
export interface BackupLeftOut {
  id: string
  ai: string
  reason: LeftOutReason | SecretReason | 'unreadable' | 'private' | 'unknown'
}

/** A file of the library, relative to its folder with `/`, and its content in base64. */
export interface BackupFile {
  path: string
  data: string
}

/** One copy in Drive. `manifest` is the library's backup manifest (disk format, portable paths). */
export interface LibraryBackup {
  version: 1
  kind: 'library'
  at: string
  computer: BackupComputer
  manifest: Record<string, unknown>
  profiles: string | null
  files: BackupFile[]
  stripped: StrippedConnector[]
  /** What stayed out, without the private and unknown items: a copy never names one. */
  leftOut: BackupLeftOut[]
  /** Only in a checked copy, never in its text: what `withOwnIds` found out about the names. */
  names?: CopyNames
}

/** The items of a checked copy by the ids it shows: two of one name are `docs` and `docs#2`. */
export interface CopyNames {
  /** The library's id of each one, by AI and shown id. */
  library: ReadonlyMap<string, string>
  /** The ones whose record an older version left out of the copy, and that got it back from their file. */
  recovered: ReadonlySet<string>
  /** The files with no record, whose item is not known. */
  lost: readonly string[]
}

export interface BuiltBackup {
  backup: LibraryBackup
  /** The JSON that goes to Drive. */
  text: string
  bytes: number
  /** How many items go. */
  items: number
  /** The id each item that goes is shown with, by its place in the library (`storedPath`). */
  ids: ReadonlyMap<string, string>
  /** The library's id of each one that stayed out. */
  libraryId: ReadonlyMap<BackupLeftOut, string>
  /** Everything that stayed out, the private items included: for the person at this computer, never sent. */
  leftOut: BackupLeftOut[]
  /** Entries of profiles.json that name something private and do not go. */
  profilesPrivate: number
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const PROFILES_ID = 'profiles.json'

type Places = { toCopy: (place: string) => string; toHere: (place: string) => string }

/** The usual folder of the AIs whose folder changes with the system or with a variable: how a copy names it. */
const USUAL_FOLDER: Partial<Record<string, string>> = { vscode: '~/.copilot', 'gemini-cli': '~/.gemini', windsurf: '~/.config/devin', opencode: '~/.config/opencode' }

/**
 * An AI's places between a copy and this computer. A copy always names the usual ones (`~/.claude/…` and
 * `~/.claude.json`, `~/.config/devin/…`); a variable such as `CLAUDE_CONFIG_DIR`, or the system, may put them elsewhere
 * here. A folder outside the home has no `~` form: the library takes nothing from or to it in a copy, so nothing changes.
 */
function placesOf(ctl: ContextController, ai: unknown): Places {
  const { home } = ctl.environment
  const portable = (p: string) => {
    const r = relative(home, p)
    return r && !isAbsolute(r) && r.split(/[\\/]/)[0] !== '..' ? `~/${r.split(/[\\/]/).join('/')}` : null
  }
  const pairs: [string | null, string][] = []
  if (ai === 'claude') {
    const { dir, json } = claudePaths(ctl.environment)
    // The configuration file first: moved, it is inside the folder.
    pairs.push([portable(json), '~/.claude.json'], [portable(dir), '~/.claude'])
  } else if (typeof ai === 'string' && Object.hasOwn(USUAL_FOLDER, ai)) pairs.push([portable(ctl.folder(ai as Ai)), USUAL_FOLDER[ai]!])
  const same = (p: string) => p
  if (pairs.some(([here]) => !here) || pairs.every(([here, usual]) => here === usual)) return { toCopy: same, toHere: same }
  const change = (list: readonly (readonly [string, string])[]) => (p: string) => {
    for (const [from, to] of list) if (p === from || p.startsWith(`${from}/`)) return to + p.slice(from.length)
    return p
  }
  const known = pairs as [string, string][]
  return { toCopy: change(known), toHere: change(known.map(([here, usual]) => [usual, here])) }
}

/** An item's record with each of its places changed: where it goes back to and its instructions file. */
function withPlaces(ctl: ContextController, record: Record<string, unknown>, way: keyof Places): Record<string, unknown> {
  const change = placesOf(ctl, record.ai)[way]
  const place = (o: Record<string, unknown>, k: string) => (typeof o[k] === 'string' ? { [k]: change(o[k]) } : {})
  return { ...record, ...place(record, 'instructionsFile'), ...(isObj(record.lever) ? { lever: { ...record.lever, ...place(record.lever, 'path'), ...place(record.lever, 'file') } } : {}) }
}

/**
 * A copy's record with the places of this computer. OpenCode's connectors go to the file and the key this computer uses:
 * `opencode.json` or `opencode.jsonc`, `mcp.<name>` or `mcp.servers.<name>`.
 */
export function recordHere(ctl: ContextController, record: Record<string, unknown>): Record<string, unknown> {
  const here = withPlaces(ctl, record, 'toHere')
  if (record.ai !== 'opencode' || !isObj(here.lever) || here.lever.mode !== 'json' || !Array.isArray(here.lever.key)) return here
  const own = ctl.adapters.opencode.serverLever?.(String(here.lever.key.at(-1)))
  const place = own?.mode === 'json' ? relative(ctl.environment.home, own.file) : ''
  if (own?.mode !== 'json' || !place || isAbsolute(place) || place.startsWith('..')) return here
  return { ...here, lever: { ...here.lever, file: `~/${place.split(/[\\/]/).join('/')}`, key: own.key } }
}

/** A manifest with every record changed, and the key orders of the files that moved. */
function withRecords(manifest: Record<string, unknown>, change: (record: Record<string, unknown>) => Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(manifest.stored)) return manifest
  const moved = new Map<string, string>()
  const place = (r: Record<string, unknown>) => (isObj(r.lever) && typeof r.lever.file === 'string' && Array.isArray(r.lever.key) ? `${r.lever.file}#${r.lever.key.slice(0, -1).join('.')}` : null)
  const stored = manifest.stored.map((r: unknown) => {
    if (!isObj(r)) return r
    const next = change(r)
    const [from, to] = [place(r), place(next)]
    if (from && to) moved.set(from, to)
    return next
  })
  const orders = isObj(manifest.keyOrders) ? Object.fromEntries(Object.entries(manifest.keyOrders).map(([k, v]) => [moved.get(k) ?? k, v])) : undefined
  return { ...manifest, stored, ...(orders ? { keyOrders: orders } : {}) }
}

export const nameKey = (x: { id?: unknown; ai?: unknown }) => `${String(x.ai)}\n${String(x.id)}`

/** The id each entry of the library is shown with: the one of the screens when two have the same name. */
function idsHere(ctl: ContextController, entries: readonly Record<string, unknown>[]): Map<Record<string, unknown>, string> {
  const all = entries.map((r) => ({ id: String(r.id), ai: String(r.ai) }))
  const ids = new Map(shownIds(all).map((id, n) => [entries[n]!, id]))
  const groups = new Map<string, Record<string, unknown>[]>()
  for (const r of entries) {
    const same = groups.get(nameKey(r))
    if (same) same.push(r)
    else groups.set(nameKey(r), [r])
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const id = String(group[0]!.id)
    const listed = ctl.items(String(group[0]!.ai) as Ai).filter((i) => i.inLibrary && (i.id === id || i.id.startsWith(`${id}#`)))
    if (listed.length === group.length) group.forEach((r, n) => ids.set(r, listed[n]!.id))
  }
  return ids
}

/**
 * What one copy carries (R2 to R9). Reads only. Items in place, outside the home folder or gone are left out by the
 * library; the detector leaves out an item with a secret file, a secret in a text file or a link; connectors lose their
 * env and header values; the home folder becomes `~`. `check` says what is private (`privateCheck`): it stays out, with
 * whatever names it in the key orders and in profiles.json; null only where there is no catalog to compare with. Throws `library` for an unreadable manifest and `too-big` above
 * 20 MB, before anything is sent.
 */
export function buildBackup(ctl: ContextController, { computer, check, now = new Date() }: { computer: BackupComputer; check: PrivateCheck | null; now?: Date }): BuiltBackup {
  const found = ctl.library.inspect()
  if (found.manifest === null) throw new BackupError('library', found.error)
  let exp
  try {
    exp = ctl.exportLibrary()
  } catch (e) {
    // The manifest was read just above: what failed is an item's copy in the library (or the manifest changed meanwhile).
    throw new BackupError('files', e instanceof Error ? e.message : String(e))
  }
  if (exp.items.length > MAX_BACKUP_ITEMS) throw new BackupError('too-many')
  // The raw size first: base64 only makes it bigger, so a library past the limit is refused before reading it.
  const raw = exp.items.reduce((n, i) => n + i.files.reduce((m, f) => m + f.size, 0), 0) + (exp.profiles?.length ?? 0)
  if (raw > MAX_BACKUP_BYTES) throw new BackupError('too-big')

  const home = ctl.environment.home
  const folder = ctl.library.folder
  const records = Array.isArray(exp.manifest.stored) ? (exp.manifest.stored as Record<string, unknown>[]) : []
  const here = Array.isArray(found.manifest.stored) ? (found.manifest.stored as unknown[]).filter(isObj) : []
  const recordsNamed = new Map<string, Record<string, unknown>[]>()
  for (const r of [...here, ...records]) {
    const same = recordsNamed.get(nameKey(r))
    if (same) same.push(r)
    else recordsNamed.set(nameKey(r), [r])
  }
  /** By the item's record in the library, or by its id alone when there is none. */
  const judge = (id: string, ai: string): 'private' | 'unknown' | null => {
    if (!check) return null
    if (check.entry(id)) return 'private'
    const why = (recordsNamed.get(nameKey({ id, ai })) ?? []).map(check.record)
    return why.includes('private') ? 'private' : why.includes('unknown') ? 'unknown' : null
  }
  const judged = new Map<string, ReturnType<typeof judge>>()
  const own = (id: string, ai: string) => {
    const key = nameKey({ id, ai })
    if (!judged.has(key)) judged.set(key, judge(id, ai))
    return judged.get(key)!
  }
  // Two items may have one name (core/same-name-in-copies.md): the record is the one of the same file, and each one is said by the id of the screens.
  const ids = idsHere(ctl, here)
  const entryOf = new Map(here.map((r) => [r.storedPath, r]))
  const alone = new Set<string>()
  const shared = new Set<string>()
  for (const r of here) (alone.has(nameKey(r)) ? shared : alone).add(nameKey(r))
  const exported = new Set<unknown>(exp.items.map((i) => i.source))
  /** The ones not exported, by name, the last one first. */
  const notExported = new Map<string, Record<string, unknown>[]>()
  for (const r of [...here].reverse()) if (!exported.has(r.storedPath)) notExported.set(nameKey(r), notExported.get(nameKey(r)) ?? []).get(nameKey(r))!.push(r)
  const shownOut = (l: { id: string; ai: string }) => {
    const r = notExported.get(nameKey(l))?.pop()
    return r ? ids.get(r)! : l.id
  }
  const leftOut: BackupLeftOut[] = []
  const libraryId = new Map<BackupLeftOut, string>()
  const stays = (id: string, l: BackupLeftOut) => {
    leftOut.push(l)
    libraryId.set(l, id)
  }
  for (const l of exp.leftOut) stays(l.id, { id: shownOut(l), ai: l.ai, reason: own(l.id, l.ai) ?? l.reason })
  const shown = new Map<string, string>()
  const stripped: StrippedConnector[] = []
  const files: BackupFile[] = []
  const kept = new Set<Record<string, unknown>>()
  const recordAt = new Map(records.map((r) => [r.storedPath, r]))

  for (const item of exp.items) {
    const id = ids.get(entryOf.get(item.source) ?? {}) ?? item.id
    const out = (reason: BackupLeftOut['reason']) => stays(item.id, { id, ai: item.ai, reason })
    const reserved = own(item.id, item.ai)
    if (reserved) {
      out(reserved)
      continue
    }
    if (item.files.some((f) => f.link)) {
      out('link')
      continue
    }
    if (item.files.some((f) => isSecretFileName(f.path))) {
      out('secretFile')
      continue
    }
    const record = recordAt.get(item.path)
    if (!record) {
      out('missing')
      continue
    }
    const connector = isObj(record.lever) && record.lever.mode === 'json'
    const mine: BackupFile[] = []
    const fields: string[] = []
    let reason: BackupLeftOut['reason'] | null = null
    for (const f of item.files) {
      // A file that cannot be read (locked, no permission) leaves only its item out, listed as `unreadable`.
      let buf: Buffer
      try {
        buf = readFileSync(join(folder, ...f.path.split('/')))
      } catch {
        reason = 'unreadable'
        break
      }
      if (connector) {
        let value: unknown
        try {
          value = JSON.parse(buf.toString('utf8').replace(/^﻿/, ''))
        } catch {
          value = null
        }
        if (!isObj(value)) {
          reason = 'unreadable'
          break
        }
        const c = cleanConnector(value, home)
        fields.push(...c.fields)
        mine.push({ path: f.path, data: Buffer.from(JSON.stringify(c.value, null, 2)).toString('base64') })
        continue
      }
      // A binary file is not read as text: no secret or path is looked for in it.
      if (buf.includes(0)) {
        mine.push({ path: f.path, data: buf.toString('base64') })
        continue
      }
      const text = buf.toString('utf8')
      if (hasSecret(text)) {
        reason = 'secretText'
        break
      }
      mine.push({ path: f.path, data: Buffer.from(toTilde(text, home)).toString('base64') })
    }
    if (reason) {
      out(reason)
      continue
    }
    kept.add(record)
    shown.set(item.path, id)
    files.push(...mine)
    if (fields.length) stripped.push({ id, ai: item.ai, fields, ...(shared.has(nameKey(item)) ? { path: item.path } : {}) })
  }

  let profiles = exp.profiles
  if (profiles !== null && hasSecret(profiles)) {
    profiles = null
    leftOut.push({ id: PROFILES_ID, ai: '', reason: 'secretText' })
  }
  let profilesPrivate = 0
  if (profiles !== null && check) {
    const { text, removed } = publicProfiles(profiles, check)
    profiles = text
    profilesPrivate = removed
    // Not JSON: it may name something private, and there is no way to take it out.
    if (text === null) leftOut.push({ id: PROFILES_ID, ai: '', reason: 'unreadable' })
  }
  const orders = check && 'keyOrders' in exp.manifest ? { keyOrders: publicKeyOrders(exp.manifest.keyOrders, check) } : {}
  const manifest = cleanStrings(withRecords({ ...exp.manifest, ...orders, stored: records.filter((r) => kept.has(r)) }, (r) => withPlaces(ctl, r, 'toCopy')), home)
  const backup: LibraryBackup = {
    version: 1,
    kind: 'library',
    at: now.toISOString(),
    computer: { id: computer.id, name: computer.name },
    manifest,
    profiles: profiles === null ? null : toTilde(profiles, home),
    files,
    stripped,
    leftOut: leftOut.filter((l) => l.reason !== 'private' && l.reason !== 'unknown'),
  }
  const text = JSON.stringify(backup)
  const bytes = Buffer.byteLength(text)
  if (bytes > MAX_BACKUP_BYTES) throw new BackupError('too-big')
  return { backup, text, bytes, items: kept.size, ids: shown, libraryId, leftOut, profilesPrivate }
}

/** A path inside the library a copy may write to: relative, with `/`, no empty, `.` or `..` segment, no drive letter. */
const safePath = (p: unknown): p is string =>
  typeof p === 'string' && p.length > 0 && p.length <= 1000 && p.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && !/[\\:\u0000-\u001f]/.test(s))

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

const recordsIn = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter(isObj) : [])

/**
 * A checked copy where every item has an id of its own to be shown and judged by (R3a), and where a file an older version
 * sent with no record has it again. The library's own ids stay in `names`, for the import.
 */
function withOwnIds(backup: LibraryBackup): LibraryBackup & { names: CopyNames } {
  if (backup.names) return { ...backup, names: backup.names }
  const all = Array.isArray(backup.manifest.stored) ? (backup.manifest.stored as unknown[]) : []
  const data = new Map(backup.files.map((f) => [f.path, f.data]))
  const { found, lost } = lostRecords(all, [...data.keys()], (path) => (data.has(path) ? Buffer.from(data.get(path)!, 'base64') : undefined))
  // The files that got a record count too: each is one more item to compare and to import.
  if (all.length + found.length > MAX_BACKUP_ITEMS) throw new BackupError('too-many')
  const read = backupManifestFromDisk({ version: 1, stored: [...all, ...found] })
  if (!read) throw new BackupError('invalid', 'manifest')
  const records = recordsIn(backupManifestToDisk(read.stored, {}).stored)
  const back = new Set(found.map((r) => r.storedPath))
  const ids = shownIds(records.map((r) => ({ id: String(r.id), ai: String(r.ai) })))
  const library = new Map<string, string>()
  const recovered = new Set<string>()
  const byPath = new Map<unknown, string>()
  const stored = records.map((r, n) => {
    const mine = { ...r, id: ids[n]! }
    library.set(nameKey(mine), String(r.id))
    byPath.set(r.storedPath, ids[n]!)
    if (back.has(r.storedPath)) recovered.add(nameKey(mine))
    return mine
  })
  return {
    ...backup,
    manifest: { ...backup.manifest, stored: [...stored, ...read.opaque] },
    stripped: backup.stripped.map((s) => ({ ...s, id: (s.path !== undefined && byPath.get(s.path)) || s.id })),
    names: { library, recovered, lost: [...lost.keys()] },
  }
}

/** A copy that came back from Drive, checked (R13): anything that is not a copy of ours throws `invalid`. */
export function parseBackup(text: string): LibraryBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('invalid', 'not JSON')
  }
  if (!isObj(raw) || raw.version !== 1 || raw.kind !== 'library') throw new BackupError('invalid', 'not a library backup')
  let read: ReturnType<typeof backupManifestFromDisk>
  try {
    read = backupManifestFromDisk(raw.manifest)
  } catch {
    // The library makes text of what it finds, and not everything can be text (`{"toString": 1}`).
    read = null
  }
  if (!read) throw new BackupError('invalid', 'manifest')
  if (read.stored.length + read.opaque.length > MAX_BACKUP_ITEMS) throw new BackupError('too-many')
  const manifest = backupManifestToDisk(read.stored, read.orders)
  if (!Array.isArray(raw.files)) throw new BackupError('invalid', 'files')
  const files: BackupFile[] = []
  for (const f of raw.files) {
    if (!isObj(f) || !safePath(f.path) || typeof f.data !== 'string' || f.data.length % 4 !== 0 || !BASE64.test(f.data)) throw new BackupError('invalid', 'file')
    files.push({ path: f.path, data: f.data })
  }
  // Two files that are one on some disks: which of them comes in would depend on the computer.
  const seen = new Set<string>()
  const double = files.find((f) => seen.size === seen.add(folded(f.path)).size)
  if (double) throw new BackupError('invalid', double.path)
  const computer = isObj(raw.computer) ? raw.computer : {}
  const list = <T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.filter(isObj).map(map) : [])
  return withOwnIds({
    version: 1,
    kind: 'library',
    at: typeof raw.at === 'string' ? raw.at : '',
    computer: { id: String(computer.id ?? ''), name: String(computer.name ?? '') },
    // Written again from what the library read, so the policy, the plan and the import judge the same records.
    manifest: { ...manifest, stored: [...(manifest.stored as unknown[]), ...read.opaque] },
    profiles: typeof raw.profiles === 'string' ? raw.profiles : null,
    files,
    stripped: list(raw.stripped, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), fields: strings(x.fields), ...(typeof x.path === 'string' ? { path: x.path } : {}) })),
    leftOut: list(raw.leftOut, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), reason: String(x.reason ?? '') as BackupLeftOut['reason'] })),
  })
}

/** The same path for a disk that takes no notice of case or of how an accent is written. */
const folded = (p: string) => p.normalize('NFC').toLowerCase()

/** The configuration of a copy's connector, read from the file that comes in: what `installJudge` judges it by (core/team-policy.md R21). Null for any other record. */
export function copyConfigs(files: readonly BackupFile[]): (record: Record<string, unknown>) => unknown {
  const byPath = new Map(files.map((f) => [folded(f.path), f.data]))
  return ({ storedPath }) => {
    const data = typeof storedPath === 'string' ? byPath.get(folded(storedPath)) : undefined
    if (data === undefined) return null
    try {
      return JSON.parse(Buffer.from(data, 'base64').toString('utf8').replace(/^\ufeff/, '')) as unknown
    } catch {
      return null
    }
  }
}

/** Removes the temporary folder by hand: the old Node 24 `rmSync` skips a path with an accent on Windows. */
function removeTree(p: string): void {
  let st
  try {
    st = lstatSync(p)
  } catch {
    return
  }
  if (st.isDirectory() && !st.isSymbolicLink()) {
    for (const n of readdirSync(p)) removeTree(join(p, n))
    rmdirSync(p)
  } else unlinkSync(p)
}

const ONE_DAY = 24 * 60 * 60 * 1000

/** Removes what a restore that was cut short left behind: only folders with the exact name `mkdtemp` gives here, older than a day. */
function removeLeftovers(root: string): void {
  let names: string[]
  try {
    names = readdirSync(root).filter((n) => /^sa-restore-[A-Za-z0-9]{6}$/.test(n))
  } catch {
    return
  }
  for (const n of names) {
    const p = join(root, n)
    try {
      const st = lstatSync(p)
      if (st.isDirectory() && Date.now() - st.mtimeMs > ONE_DAY) removeTree(p)
    } catch {
      // In use, or somebody else's: it stays.
    }
  }
}

/**
 * What happens to an item of a copy: the library's own answers and `different`, another version of the only item of its
 * name, which stays in the copy unless the person asks for it (R14b).
 */
export type RestoreStatus = ImportResult['items'][number]['status'] | 'different'
export type RestoredItem = Omit<ImportResult['items'][number], 'status'> & { status: RestoreStatus }
export type Restored = Omit<ImportResult, 'items'> & { items: RestoredItem[] }

export interface RestoreOptions {
  /** Brings, as a second item of its name, what is `different` here. */
  different?: boolean
  /** Only the plan: nothing changes on the computer (R13). */
  simulate?: boolean
  /** Where the temporary folder goes (tests); the system's temp folder by default. */
  tempRoot?: string
  /** Gets what the import would do and every connector it would take, before anything is written here. What it throws stops the restore. */
  check?: (plan: Restored, connectors: IncomingConfig[]) => void
}

/** A connector the import takes. */
export interface IncomingConfig {
  id: string
  ai: string
  /** The name it gets in the AI. */
  name: string
  /** The configuration of the copy, read from the file that comes in; null when it could not be read. */
  config: Record<string, unknown> | null
}

/** A connector that comes in: what it runs and the fields to fill in before it goes back to the AI. */
export interface IncomingConnector {
  id: string
  ai: string
  /** The name it gets in the AI, when the id says another one. */
  name?: string
  /** The variables it sets, the command with its arguments or the address, and any other field. Hidden characters show as their code. */
  runs: string
  fill: string[]
}

/** What the person sees of a connector that comes in. One that cannot be shown stops the pull or the restore, so nobody confirms what they did not see. */
export function shownConnector({ id, ai, name, config }: IncomingConfig): IncomingConnector {
  if (!config) throw new BackupError('invalid', showHidden(id || name, { exact: true }))
  const fill = emptyFields(config).map((f) => showHidden(f, { exact: true }))
  const runs = connectorRuns(config)
  return { id, ai, ...(id === `${ai}:mcp:${name}` ? {} : { name: showHidden(name, { exact: true }) }), runs, fill: runs.includes('***') ? [...fill, '***'] : fill }
}

/** The name a connector gets in the AI's file; any other item's own. */
const keyOf = (r: StoredItem): string => (r.lever.mode === 'json' ? (r.lever.key.at(-1) ?? '') : r.name)

/** The id says the item's own folder or file, as the library writes it: `claude:skill:pdf`, `claude:command:git:commit`. */
function idOfPlace(r: StoredItem, path: string): boolean {
  const start = `${r.ai}:${String((backupManifestToDisk([r], {}).stored as { kind: unknown }[])[0]?.kind)}:`
  const name = folded(r.id.slice(start.length))
  const place = `:${folded(path).split(/[\\/]/).filter(Boolean).join(':')}`
  return r.id.startsWith(start) && name !== '' && [place, place.replace(/\.[^.:]+$/, '')].some((p) => p.endsWith(`:${name}`))
}

/**
 * Why a record that says one thing and does another stays out, in the language of the library's own reasons
 * (context-controller.ts): a connector written with a name that is not its own, or anything else with the id of another
 * item. A connector's id may differ: the plan shows its name and what it runs.
 */
function falseName(r: StoredItem): string | null {
  const en = process.env.SPECIALIST_LANG === 'en'
  if (keyOf(r) !== r.name) return en ? `the copy calls it "${r.name}" and would write it as "${keyOf(r)}"` : `a cópia o chama de "${r.name}" e o gravaria como "${keyOf(r)}"`
  if (r.lever.mode !== 'file' || idOfPlace(r, r.lever.path)) return null
  return en ? `the copy calls it "${r.id}" and would write it to "${r.lever.path}"` : `a cópia o chama de "${r.id}" e o gravaria em "${r.lever.path}"`
}

/** Every connector among what the import takes, by the records as the library reads them. An item with no record of its own stops it. */
function incomingConnectors(plan: Restored, stored: readonly StoredItem[], configs: ReadonlyMap<string, Record<string, unknown>>): IncomingConfig[] {
  const key = (x: { id: string; ai: string }) => `${x.id}\n${x.ai}`
  const incoming = new Set(plan.items.filter((i) => i.status === 'imported').map(key))
  const known = new Set(stored.map(key))
  for (const i of plan.items) if (i.status === 'imported' && !known.has(key(i))) throw new BackupError('invalid', i.id)
  return stored
    .filter((r) => incoming.has(key(r)) && (r.kind === 'mcp' || r.lever.mode !== 'file'))
    .map((r) => ({ id: r.id, ai: r.ai, name: keyOf(r), config: configs.get(r.storedPath ?? '') ?? null }))
}

/** An item's content as a short text to compare: a connector's configuration as a copy has it, or its files by name. */
type Content = string

const hashOf = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

/** The same value whatever the order of its keys: an object becomes its pairs, in order. */
const inKeyOrder = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(inKeyOrder)
    : isObj(v)
      ? {
          pairs: Object.keys(v)
            .sort()
            .map((k) => [k, inKeyOrder(v[k])]),
        }
      : v
const configText = (v: unknown): Content => hashOf(JSON.stringify(inKeyOrder(v)))
const filesText = (files: readonly (readonly [string, string])[]): Content => hashOf(JSON.stringify([...files].sort(([a], [b]) => (a < b ? -1 : 1))))

/** A file as a copy has it, whatever the line break; a binary one as it is. */
const asInCopy = (data: Buffer, home: string) => hashOf(data.includes(0) ? data : toTilde(data.toString('utf8'), home).replace(/\r\n/g, '\n'))

/** What an item of the copy brings; null when it cannot be read. */
function contentInCopy(r: StoredItem, under: (place: string) => readonly BackupFile[], home: string): Content | null {
  const base = r.storedPath ?? ''
  const mine = under(base).map((f) => [f.path.slice(base.length), Buffer.from(f.data, 'base64')] as const)
  if (r.lever.mode === 'file') return filesText(mine.map(([p, d]) => [p, asInCopy(d, home)]))
  try {
    return configText(JSON.parse(mine[0]![1].toString('utf8').replace(/^\ufeff/, '')))
  } catch {
    return null
  }
}

function isLink(path: string): boolean {
  try {
    readlinkSync(path)
    return true
  } catch {
    return false
  }
}

/** Past these, a folder or a file here is not what a copy brought: a copy is smaller (`MAX_BACKUP_BYTES`). */
const HERE_BYTES = 2 * MAX_BACKUP_BYTES
const HERE_ENTRIES = 20000

/** The same of a file or a folder of this computer; null when it cannot be read, has a link or a pipe, or is bigger than any copy. */
function contentOnDisk(path: string, home: string): Content | null {
  const files: [string, string][] = []
  let [bytes, entries] = [0, 0]
  const file = (p: string, rel: string): boolean => {
    const data = readRegular(p, HERE_BYTES - bytes)
    if (data === null || data === 'big') return false
    bytes += data.length
    files.push([rel, asInCopy(data, home)])
    return true
  }
  const folder = (p: string, rel: string): boolean => {
    if (isLink(p)) return false
    for (const e of readdirSync(p, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue
      const [at, name] = [join(p, e.name), `${rel}/${e.name}`]
      if (++entries > HERE_ENTRIES || !(e.isDirectory() ? folder(at, name) : e.isFile() && file(at, name))) return false
    }
    // Again, so a folder that became a link while it was read counts for nothing.
    return lstatSync(p).isDirectory()
  }
  try {
    return folder(path, '') ? filesText(files) : null
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOTDIR' || entries) return null
  }
  // An item of one file.
  try {
    return file(path, '') ? filesText(files) : null
  } catch {
    return null
  }
}

const configContent = (value: unknown, home: string): Content | null => (isObj(value) ? configText(cleanConnector(value, home).value) : null)

/** The path on this computer of a place a record names (`~/.claude/skills/notes`); null when it is not one inside the home folder. */
export function placeIn(home: string, place: unknown): string | null {
  if (typeof place !== 'string' || !place.startsWith('~/') || place.split(/[\\/]/).includes('..')) return null
  return join(home, ...place.slice(2).split('/'))
}

/** The text of a configuration file, null when it is missing. Throws when it is not a regular file or is bigger than an AI's file is. A link is followed: people keep these files elsewhere. */
export function configFileText(path: string): string | null {
  let data: ReturnType<typeof readRegular>
  try {
    data = readRegular(path, 4 * MAX_BACKUP_BYTES, { links: true })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
  if (data === null || data === 'big') throw new BackupError('files', path)
  return data.toString('utf8')
}

/** The connector of a file of the library, as a copy would have it; null when it is not there or cannot be read. */
function connectorOnDisk(path: string, home: string): Content | null {
  try {
    const text = configFileText(path)
    return text === null ? null : configContent(readConfigJsonc(path, text), home)
  } catch {
    return null
  }
}

/** What is here of an item: the contents of its name in the library, and what is at its own place; null for one that cannot be read. */
interface Here {
  library: ReadonlySet<Content | null>
  /** In the AI, and what the library took from the same place with another name. */
  place: readonly (Content | null)[]
}

/**
 * What of an item of a copy is here, by its record as the library reads it, with the library's id. A copy has no secret
 * value and says `~` for the home folder, so what is here is compared as a copy would have it. Ask only of a record the
 * import did not refuse: it reads the place the record names. The library is read once, so a `createHere` made before a
 * change does not see it.
 */
function createHere(ctl: ContextController): (r: StoredItem) => Here {
  const { home } = ctl.environment
  const known = new Map<string, unknown>()
  const once = <T>(key: string, read: () => T): T => {
    if (!known.has(key)) known.set(key, read())
    return known.get(key) as T
  }
  /** A place of this computer as one text: Windows takes no notice of case. */
  const placeKey = (ai: string, mode: string, path: string, key: readonly string[]) => JSON.stringify([ai, mode, process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path), key])
  const byName = new Map<string, StoredItem[]>()
  const byPlace = new Map<string, StoredItem[]>()
  const add = (map: Map<string, StoredItem[]>, key: string, s: StoredItem) => {
    const same = map.get(key)
    if (same) same.push(s)
    else map.set(key, [s])
  }
  for (const s of ctl.library.read().stored) {
    add(byName, nameKey(s), s)
    if (s.lever.mode === 'file') add(byPlace, placeKey(s.ai, 'file', s.lever.path, []), s)
    else if (s.lever.mode === 'json') add(byPlace, placeKey(s.ai, 'json', s.lever.file, s.lever.key), s)
  }
  const contentOf = ({ storedPath, lever }: StoredItem) => (storedPath ? once(`${lever.mode}\n${storedPath}`, () => (lever.mode === 'file' ? contentOnDisk(storedPath, home) : connectorOnDisk(storedPath, home))) : null)
  /** What the AI has there: nothing, one content, or null when it cannot be read. */
  const inAi = (there: string, lever: StoredItem['lever']): (Content | null)[] => {
    if (lever.mode === 'file') return lstatSync(there, { throwIfNoEntry: false }) ? [contentOnDisk(there, home)] : []
    if (lever.mode !== 'json') return []
    try {
      const text = configFileText(there)
      let at: unknown = text === null ? undefined : readConfigJsonc(there, text)
      for (const k of lever.key) at = isObj(at) && Object.hasOwn(at, k) ? at[k] : undefined
      return at === undefined ? [] : [configContent(at, home)]
    } catch {
      // It cannot be read: the library says so, with the file.
      return []
    }
  }
  return (r) => {
    const name = nameKey(r)
    const library = once(`name\n${name}`, () => new Set((byName.get(name) ?? []).map(contentOf)))
    const { lever } = r
    const there = placeIn(home, lever.mode === 'file' ? lever.path : lever.mode === 'json' ? lever.file : null)
    if (!there) return { library, place: [] }
    const key = placeKey(r.ai, lever.mode, there, lever.mode === 'json' ? lever.key : [])
    return { library, place: once(`place\n${name}\n${key}`, () => [...(byPlace.get(key) ?? []).filter((s) => nameKey(s) !== name).map(contentOf), ...inAi(there, lever)]) }
  }
}

/** A copy's record as the library reads it, with the places of this computer; null when the library does not take it. */
const readHere = (ctl: ContextController, record: Record<string, unknown>): StoredItem | null => backupManifestFromDisk({ version: 1, stored: [recordHere(ctl, record)] })?.stored[0] ?? null

/** Says whether a very item of a copy is here: one of its name with the same content, in the library or in the AI. The record has the library's id. */
export function createSameHere(ctl: ContextController, files: readonly BackupFile[]): (record: Record<string, unknown>) => 'library' | 'ai' | null {
  const under = filesUnder(files)
  const here = createHere(ctl)
  return (record) => {
    const r = readHere(ctl, record)
    const wanted = r ? contentInCopy(r, under, ctl.environment.home) : null
    if (!r || wanted === null) return null
    const { library, place } = here(r)
    return library.has(wanted) ? 'library' : place.includes(wanted) ? 'ai' : null
  }
}

/**
 * How many items of one name a restore brings. The library compares each one with all the others of its place, so thousands
 * of them, which only a copy made to stop this computer has, would take hours.
 */
export const MAX_OF_ONE_NAME = 50

/** In the language of the library's own reasons (context-controller.ts). */
const said = (pt: string, en: string) => (process.env.SPECIALIST_LANG === 'en' ? en : pt)

/**
 * Brings a checked copy into the library through the library's import (R13, R14): the files go to a temporary folder,
 * removed at the end, and every item is checked there. With `simulate`, nothing changes. Nothing local is ever replaced;
 * an unreadable library manifest throws `library` before anything is written.
 */
export function restoreBackup(ctl: ContextController, copy: LibraryBackup, { simulate = false, different = false, tempRoot = tmpdir(), check }: RestoreOptions = {}): Restored {
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
  // The local library manifest first: unreadable, nothing is written and the person is told nothing changed.
  try {
    ctl.library.check()
  } catch (e) {
    throw new BackupError('library', message(e))
  }
  const home = ctl.environment.home
  const backup = withOwnIds(copy)
  const { names } = backup
  /** The record with the id the library gives it: two items of one name have the same. */
  const asStored = (r: StoredItem): StoredItem => ({ ...r, id: names.library.get(nameKey(r)) ?? r.id })
  const decoded = backupManifestFromDisk(backup.manifest)
  if (!decoded) throw new BackupError('invalid', 'manifest')
  const tooMany = (r: StoredItem) => {
    const n = (times.get(nameKey(r)) ?? 0) + 1
    times.set(nameKey(r), n)
    return n > MAX_OF_ONE_NAME ? said(`a cópia tem mais de ${MAX_OF_ONE_NAME} itens com este nome; este continua na cópia`, `the copy has more than ${MAX_OF_ONE_NAME} items of this name; this one stays in the copy`) : null
  }
  // A record that says one name and writes another is not one of ours: it stays out, and the others go on.
  const refused: RestoredItem[] = []
  const places = new Set<string>()
  const times = new Map<string, number>()
  const stored = decoded.stored.filter((r) => {
    // One file for two records: the second one would say of itself what the first one is.
    const twice = r.storedPath !== null && places.size === places.add(folded(r.storedPath)).size
    const error = falseName(asStored(r)) ?? (twice ? said('a cópia tem dois registros para o mesmo arquivo', 'the copy has two records for the same file') : null) ?? tooMany(asStored(r))
    if (error !== null) refused.push({ id: r.id, ai: r.ai, status: 'refused', error })
    return error === null
  })
  // Sent by an older version without its record, and nothing in the copy says for certain what it is.
  for (const path of names.lost) refused.push({ id: path, ai: path.split('/')[0]!, status: 'refused', error: said('a cópia tem este arquivo sem o registro dele; ele continua na cópia', 'the copy has this file without its record; it stays in the copy') })
  /** Each answer of the library with the record it is about; `among`: the records it got. */
  const answers = (items: ImportResult['items'], among: readonly StoredItem[]) => {
    // The library answers first the ones it cannot read, then the others by id, in the order they came.
    const waiting = new Map<string, StoredItem[]>()
    for (const r of [...among].reverse()) {
      const key = nameKey(asStored(r))
      const same = waiting.get(key)
      if (same) same.push(r)
      else waiting.set(key, [r])
    }
    return items.map((item, n) => ({ item, record: n < decoded.opaque.length ? null : (waiting.get(nameKey(item))?.pop() ?? null) }))
  }
  /**
   * What stays out of the import and why (R14b). The library compares what it gets with what it has, and a copy has no
   * secret value: it would take the person's own connector for another one, and bring it empty. Here the equal ones of a
   * name are paired first. When one of that name is left here, the ones left in the copy may be other versions of it, and
   * nothing says which: they stay out by name. Only what the library did not refuse is looked for on the disk: until then
   * the place a record names is what a stranger wrote.
   */
  const stayingOut = (planned: ReturnType<typeof answers>) => {
    const out = new Map<StoredItem, 'exists' | 'different'>()
    const groups = new Map<string, { record: StoredItem; there: Content | null; here: Here }[]>()
    const under = filesUnder(backup.files)
    const here = createHere(ctl)
    for (const { item, record } of planned) {
      if (!record || item.status === 'refused' || item.status === 'aiMissing') continue
      const r = readHere(ctl, recordsIn(backupManifestToDisk([asStored(record)], {}).stored)[0]!)
      if (!r) continue
      const one = { record, there: contentInCopy(r, under, home), here: here(r) }
      const same = groups.get(nameKey(r))
      if (same) same.push(one)
      else groups.set(nameKey(r), [one])
    }
    for (const group of groups.values()) {
      const there = new Set(group.map((g) => g.there))
      // What cannot be read here is equal to nothing.
      const alone = (h: Content | null) => h === null || !there.has(h)
      const left = [...group[0]!.here.library].some(alone) || group.some((g) => g.here.place.some(alone))
      for (const { record, there: mine, here: { library, place } } of group) {
        if (mine !== null && (library.has(mine) || place.includes(mine))) out.set(record, 'exists')
        else if (left && !different) out.set(record, 'different')
      }
    }
    return out
  }
  /** One answer, with the id shown for its record and what was decided here. */
  const named = ({ item, record: r }: ReturnType<typeof answers>[number], why?: 'exists' | 'different'): RestoredItem => {
    if (!r) return item
    if (why) return { id: r.id, ai: item.ai, status: why }
    const recovered = item.status === 'imported' && names.recovered.has(nameKey(r))
    return { ...item, id: r.id, ...(recovered ? { error: said('a cópia só tinha o arquivo dele, sem o registro: confira antes de usar', 'the copy had only its file, without its record: check it before using it') } : {}) }
  }
  const connectorPaths = [...new Set(stored.flatMap((r) => (r.lever.mode === 'json' && safePath(r.storedPath) ? [r.storedPath] : [])))]
  // Two files that are one on some disks: which of them comes in would depend on the computer.
  const written = new Map<string, number>()
  for (const f of backup.files) written.set(folded(f.path), (written.get(folded(f.path)) ?? 0) + 1)
  const double = connectorPaths.find((p) => (written.get(folded(p)) ?? 0) > 1)
  if (double) throw new BackupError('invalid', double)
  removeLeftovers(tempRoot)
  let folder: string
  try {
    folder = mkdtempSync(join(tempRoot, 'sa-restore-'))
  } catch (e) {
    throw new BackupError('files', message(e))
  }
  const at = (path: string) => join(folder, ...path.split('/'))
  const save = (path: string, data: string | Buffer) => {
    try {
      mkdirSync(dirname(at(path)), { recursive: true })
      writeFileSync(at(path), data)
    } catch (e) {
      throw new BackupError('files', message(e))
    }
  }
  try {
    const own = new Set(stored.map((r) => r.storedPath))
    for (const f of backup.files) if (andFolders(f.path).some((p) => own.has(p))) save(f.path, Buffer.from(f.data, 'base64'))
    // Read back from the disk by the record's path and with the library's own reader, as the import does: what is shown
    // is the file that comes in. One it cannot read has no place here: the import refuses it, or `incomingConnectors`
    // gives null and nobody can show it.
    const configs = new Map<string, Record<string, unknown>>()
    for (const path of connectorPaths) {
      const value: unknown = readJson(at(path), undefined)
      if (isObj(value)) configs.set(path, value)
    }
    // Their `~` goes back to this computer's home folder (R14): the AIs start them without a shell.
    for (const [path, value] of configs) save(path, JSON.stringify(expandConnector(value, home), null, 2))
    const send = (some: readonly StoredItem[], simulated: boolean) => {
      // The description of a connector is what it runs, never what the copy says of it.
      const records = some.map((r) => {
        const config = r.lever.mode === 'json' ? configs.get(r.storedPath ?? '') : undefined
        return asStored(config ? { ...r, description: connectorRuns(config) } : r)
      })
      const manifest = backupManifestToDisk(records, decoded.orders)
      const all = { ...manifest, stored: [...(manifest.stored as unknown[]), ...decoded.opaque] }
      return ctl.importLibrary({ manifest: withRecords(all, (r) => recordHere(ctl, r)), folder, profiles: backup.profiles }, { simulate: simulated })
    }
    let seen: { plan: ImportResult; planned: ReturnType<typeof answers>; out: ReturnType<typeof stayingOut> } | null = null
    /** What the library would do with all of it, asked once. */
    const look = () => {
      if (seen) return seen
      const plan = send(stored, true)
      const planned = answers(plan.items, stored)
      return (seen = { plan, planned, out: stayingOut(planned) })
    }
    const run = (simulated: boolean): Restored => {
      let writing = false
      try {
        const { plan, planned, out } = look()
        if (simulated) return { ...plan, items: [...planned.map((a) => named(a, a.record ? out.get(a.record) : undefined)), ...refused] }
        const coming = stored.filter((r) => !out.has(r))
        writing = true
        const done = send(coming, false)
        const kept = planned.flatMap((a) => (a.record && out.has(a.record) ? [named(a, out.get(a.record))] : []))
        return { ...done, items: [...answers(done.items, coming).map((a) => named(a)), ...kept, ...refused] }
      } catch (e) {
        // A simulation writes nothing; for real, a failure in the import may come after items went in.
        throw new BackupError(writing ? 'partial' : 'library', message(e))
      }
    }
    if (!check) return run(simulate)
    const plan = run(true)
    check(plan, incomingConnectors(plan, stored, configs))
    return simulate ? plan : run(false)
  } finally {
    try {
      removeTree(folder)
    } catch {
      // A temporary folder left behind does not undo what was restored.
    }
  }
}
