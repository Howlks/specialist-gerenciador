// The library backup the manager keeps in the person's Drive (manager/drive-backup-and-export.md): what one copy carries,
// built from the library's own export with every secret and the home folder taken out, the check of a copy that comes
// back, and the restore through the library's import, which never replaces anything that is already here.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { backupManifestFromDisk, backupManifestToDisk, claudePaths, type ImportResult, type LeftOutReason, type StoredItem } from 'specialist-context'
import { MAX_BACKUP_BYTES } from '../backup/copies.ts'
import { publicKeyOrders, publicProfiles, type PrivateCheck } from '../backup/private.ts'
import { cleanConnector, cleanStrings, connectorRuns, expandConnector, hasSecret, isSecretFileName, toTilde, type SecretReason } from '../backup/secrets.ts'
import type { ContextController } from './context-controller.ts'

export type BackupErrorCode = 'library' | 'too-big' | 'invalid' | 'files' | 'partial'

/**
 * `library`: the library manifest cannot be read (nothing changed); `too-big`: above 20 MB; `invalid`: a copy that is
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
}

export interface BuiltBackup {
  backup: LibraryBackup
  /** The JSON that goes to Drive. */
  text: string
  bytes: number
  /** How many items go. */
  items: number
  /** Everything that stayed out, the private items included: for the person at this computer, never sent. */
  leftOut: BackupLeftOut[]
  /** Entries of profiles.json that name something private and do not go. */
  profilesPrivate: number
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const PROFILES_ID = 'profiles.json'

/**
 * Claude Code's places between a copy and this computer. A copy always names the usual ones (`~/.claude/…` and
 * `~/.claude.json`); `CLAUDE_CONFIG_DIR` may put them elsewhere here. A folder outside the home has no `~` form: the
 * library takes nothing from or to it in a copy, so nothing changes.
 */
export function claudePlaces(ctl: ContextController): { toCopy: (place: string) => string; toHere: (place: string) => string } {
  const { home } = ctl.environment
  const { dir, json } = claudePaths(ctl.environment)
  const portable = (p: string) => {
    const r = relative(home, p)
    return r && !isAbsolute(r) && r.split(/[\\/]/)[0] !== '..' ? `~/${r.split(/[\\/]/).join('/')}` : null
  }
  const [myDir, myJson] = [portable(dir), portable(json)]
  const same = (p: string) => p
  if (!myDir || !myJson || myDir === '~/.claude') return { toCopy: same, toHere: same }
  // The configuration file first: moved, it is inside the folder.
  const change = (pairs: readonly (readonly [string, string])[]) => (p: string) => {
    for (const [from, to] of pairs) if (p === from || p.startsWith(`${from}/`)) return to + p.slice(from.length)
    return p
  }
  return { toCopy: change([[myJson, '~/.claude.json'], [myDir, '~/.claude']]), toHere: change([['~/.claude.json', myJson], ['~/.claude', myDir]]) }
}

/** A manifest with each Claude Code place changed: where the items go back to, their instructions file and the key orders. */
function withPlaces(manifest: Record<string, unknown>, change: (place: string) => string): Record<string, unknown> {
  const place = (o: Record<string, unknown>, k: string) => (typeof o[k] === 'string' ? { [k]: change(o[k]) } : {})
  const stored = Array.isArray(manifest.stored) ? manifest.stored.map((r: unknown) => (isObj(r) && r.ai === 'claude' ? { ...r, ...place(r, 'instructionsFile'), ...(isObj(r.lever) ? { lever: { ...r.lever, ...place(r.lever, 'path'), ...place(r.lever, 'file') } } : {}) } : r)) : manifest.stored
  const orders = isObj(manifest.keyOrders)
    ? Object.fromEntries(
        Object.entries(manifest.keyOrders).map(([k, v]) => {
          const at = k.lastIndexOf('#')
          return [at > 0 ? change(k.slice(0, at)) + k.slice(at) : k, v]
        }),
      )
    : undefined
  return { ...manifest, stored, ...(orders ? { keyOrders: orders } : {}) }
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
  // The raw size first: base64 only makes it bigger, so a library past the limit is refused before reading it.
  const raw = exp.items.reduce((n, i) => n + i.files.reduce((m, f) => m + f.size, 0), 0) + (exp.profiles?.length ?? 0)
  if (raw > MAX_BACKUP_BYTES) throw new BackupError('too-big')

  const home = ctl.environment.home
  const folder = ctl.library.folder
  const records = Array.isArray(exp.manifest.stored) ? (exp.manifest.stored as Record<string, unknown>[]) : []
  const recordOf = (id: string, ai: string) => records.find((r) => r.id === id && r.ai === ai)
  const here = Array.isArray(found.manifest.stored) ? (found.manifest.stored as unknown[]).filter(isObj) : []
  /** By the item's record in the library, or by its id alone when there is none. */
  const own = (id: string, ai: string): 'private' | 'unknown' | null => {
    if (!check) return null
    if (check.entry(id)) return 'private'
    const why = here.concat(records).filter((r) => r.id === id && r.ai === ai).map(check.record)
    return why.includes('private') ? 'private' : why.includes('unknown') ? 'unknown' : null
  }
  const leftOut: BackupLeftOut[] = exp.leftOut.map((l) => ({ id: l.id, ai: l.ai, reason: own(l.id, l.ai) ?? l.reason }))
  const stripped: StrippedConnector[] = []
  const files: BackupFile[] = []
  const kept = new Set<Record<string, unknown>>()

  for (const item of exp.items) {
    const out = (reason: BackupLeftOut['reason']) => leftOut.push({ id: item.id, ai: item.ai, reason })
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
    const record = recordOf(item.id, item.ai)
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
    files.push(...mine)
    if (fields.length) stripped.push({ id: item.id, ai: item.ai, fields })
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
  const manifest = cleanStrings(withPlaces({ ...exp.manifest, ...orders, stored: records.filter((r) => kept.has(r)) }, claudePlaces(ctl).toCopy), home)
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
  return { backup, text, bytes, items: kept.size, leftOut, profilesPrivate }
}

/** A path inside the library a copy may write to: relative, with `/`, no empty, `.` or `..` segment, no drive letter. */
const safePath = (p: unknown): p is string =>
  typeof p === 'string' && p.length > 0 && p.length <= 1000 && p.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && !/[\\:\u0000-\u001f]/.test(s))

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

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
  const manifest = backupManifestToDisk(read.stored, read.orders)
  if (!Array.isArray(raw.files)) throw new BackupError('invalid', 'files')
  const files: BackupFile[] = []
  for (const f of raw.files) {
    if (!isObj(f) || !safePath(f.path) || typeof f.data !== 'string' || f.data.length % 4 !== 0 || !BASE64.test(f.data)) throw new BackupError('invalid', 'file')
    files.push({ path: f.path, data: f.data })
  }
  const computer = isObj(raw.computer) ? raw.computer : {}
  const list = <T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.filter(isObj).map(map) : [])
  return {
    version: 1,
    kind: 'library',
    at: typeof raw.at === 'string' ? raw.at : '',
    computer: { id: String(computer.id ?? ''), name: String(computer.name ?? '') },
    // Written again from what the library read, so the policy, the plan and the import judge the same records.
    manifest: { ...manifest, stored: [...(manifest.stored as unknown[]), ...read.opaque] },
    profiles: typeof raw.profiles === 'string' ? raw.profiles : null,
    files,
    stripped: list(raw.stripped, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), fields: strings(x.fields) })),
    leftOut: list(raw.leftOut, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), reason: String(x.reason ?? '') as BackupLeftOut['reason'] })),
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

export interface RestoreOptions {
  /** Only the plan: nothing changes on the computer (R13). */
  simulate?: boolean
  /** Where the temporary folder goes (tests); the system's temp folder by default. */
  tempRoot?: string
  /** Gets what the import would do and every connector it would take, before anything is written here. What it throws stops the restore. */
  check?: (plan: ImportResult, connectors: IncomingConfig[]) => void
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

/** The same path for a disk that takes no notice of case or of how an accent is written. */
const folded = (p: string) => p.normalize('NFC').toLowerCase()

/** The name a connector gets in the AI's file; any other item's own. */
const keyOf = (r: StoredItem): string => (r.lever.mode === 'json' ? (r.lever.key.at(-1) ?? '') : r.name)
/** In the language of the library's own reasons (context-controller.ts). */
const otherName = (r: StoredItem): string => (process.env.SPECIALIST_LANG === 'en' ? `the copy calls it "${r.name}" and would write it as "${keyOf(r)}"` : `a cópia o chama de "${r.name}" e o gravaria como "${keyOf(r)}"`)

/** Every connector among what the import takes, by the records as the library reads them. An item with no record of its own stops it. */
function incomingConnectors(plan: ImportResult, stored: readonly StoredItem[], configs: ReadonlyMap<string, Record<string, unknown>>): IncomingConfig[] {
  const key = (x: { id: string; ai: string }) => `${x.id}\n${x.ai}`
  const incoming = new Set(plan.items.filter((i) => i.status === 'imported').map(key))
  const known = new Set(stored.map(key))
  for (const i of plan.items) if (i.status === 'imported' && !known.has(key(i))) throw new BackupError('invalid', i.id)
  return stored
    .filter((r) => incoming.has(key(r)) && (r.kind === 'mcp' || r.lever.mode !== 'file'))
    .map((r) => ({ id: r.id, ai: r.ai, name: keyOf(r), config: configs.get(r.storedPath ?? '') ?? null }))
}

/**
 * Brings a checked copy into the library through the library's import (R13, R14): the files go to a temporary folder,
 * removed at the end, and every item is checked there. With `simulate`, nothing changes. Nothing local is ever replaced;
 * an unreadable library manifest throws `library` before anything is written.
 */
export function restoreBackup(ctl: ContextController, backup: LibraryBackup, { simulate = false, tempRoot = tmpdir(), check }: RestoreOptions = {}): ImportResult {
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
  // The local library manifest first: unreadable, nothing is written and the person is told nothing changed.
  try {
    ctl.library.check()
  } catch (e) {
    throw new BackupError('library', message(e))
  }
  const home = ctl.environment.home
  const decoded = backupManifestFromDisk(backup.manifest)
  if (!decoded) throw new BackupError('invalid', 'manifest')
  // A connector judged by one name and written with another is not one of ours: it stays out, and the others go on.
  const renamed = decoded.stored.filter((r) => keyOf(r) !== r.name)
  const stored = decoded.stored.filter((r) => !renamed.includes(r))
  const connectorPaths = [...new Set(stored.flatMap((r) => (r.lever.mode === 'json' && safePath(r.storedPath) ? [r.storedPath] : [])))]
  // Two files that are one on some disks: which of them comes in would depend on the computer.
  const names = new Map<string, number>()
  for (const f of backup.files) names.set(folded(f.path), (names.get(folded(f.path)) ?? 0) + 1)
  const double = connectorPaths.find((p) => (names.get(folded(p)) ?? 0) > 1)
  if (double) throw new BackupError('invalid', double)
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
    for (const f of backup.files) save(f.path, Buffer.from(f.data, 'base64'))
    // Read back from the disk by the record's path, as the import does: what is shown is the file that comes in.
    const configs = new Map<string, Record<string, unknown>>()
    for (const path of connectorPaths) {
      try {
        const value: unknown = JSON.parse(readFileSync(at(path), 'utf8').replace(/^\ufeff/, ''))
        if (isObj(value)) configs.set(path, value)
      } catch {
        // Missing or not JSON: the import refuses it. If it does not, `incomingConnectors` gives null and nobody can show it.
      }
    }
    // Their `~` goes back to this computer's home folder (R14): the AIs start them without a shell.
    for (const [path, value] of configs) save(path, JSON.stringify(expandConnector(value, home), null, 2))
    const run = (simulated: boolean) => {
      try {
        // The description of a connector is what it runs, never what the copy says of it.
        const records = stored.map((r) => {
          const config = r.lever.mode === 'json' ? configs.get(r.storedPath ?? '') : undefined
          return config ? { ...r, description: connectorRuns(config) } : r
        })
        const manifest = backupManifestToDisk(records, decoded.orders)
        const all = { ...manifest, stored: [...(manifest.stored as unknown[]), ...decoded.opaque] }
        const done = ctl.importLibrary({ manifest: withPlaces(all, claudePlaces(ctl).toHere), folder, profiles: backup.profiles }, { simulate: simulated })
        return { ...done, items: [...done.items, ...renamed.map((r) => ({ id: r.id, ai: r.ai, status: 'refused' as const, error: otherName(r) }))] }
      } catch (e) {
        // A simulation writes nothing; for real, a failure past the check above may come after items went in.
        throw new BackupError(simulated ? 'library' : 'partial', message(e))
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
