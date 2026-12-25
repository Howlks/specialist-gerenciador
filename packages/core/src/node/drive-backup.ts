// The library backup the manager keeps in the person's Drive (manager/drive-backup-and-export.md): what one copy carries,
// built from the library's own export with every secret and the home folder taken out, the check of a copy that comes
// back, and the restore through the library's import, which never replaces anything that is already here.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { backupManifestFromDisk, claudePaths, type Ai, type ImportResult, type LeftOutReason } from 'specialist-context'
import { MAX_BACKUP_BYTES } from '../backup/copies.ts'
import { publicKeyOrders, publicProfiles, type PrivateCheck } from '../backup/private.ts'
import { cleanConnector, cleanStrings, expandConnector, hasSecret, isSecretFileName, toTilde, type SecretReason } from '../backup/secrets.ts'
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
  if (!isObj(raw.manifest) || !backupManifestFromDisk(raw.manifest)) throw new BackupError('invalid', 'manifest')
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
  return {
    version: 1,
    kind: 'library',
    at: typeof raw.at === 'string' ? raw.at : '',
    computer: { id: String(computer.id ?? ''), name: String(computer.name ?? '') },
    manifest: raw.manifest,
    profiles: typeof raw.profiles === 'string' ? raw.profiles : null,
    files,
    stripped: list(raw.stripped, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), fields: strings(x.fields) })),
    leftOut: list(raw.leftOut, (x) => ({ id: String(x.id ?? ''), ai: String(x.ai ?? ''), reason: String(x.reason ?? '') as BackupLeftOut['reason'] })),
  }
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

export interface RestoreOptions {
  /** Only the plan: nothing changes on the computer (R13). */
  simulate?: boolean
  /** Where the temporary folder goes (tests); the system's temp folder by default. */
  tempRoot?: string
}

/**
 * Brings a checked copy into the library through the library's import (R13, R14): the files go to a temporary folder,
 * removed at the end, and every item is checked there. With `simulate`, nothing changes. Nothing local is ever replaced;
 * an unreadable library manifest throws `library` before anything is written.
 */
export function restoreBackup(ctl: ContextController, backup: LibraryBackup, { simulate = false, tempRoot = tmpdir() }: RestoreOptions = {}): ImportResult {
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
  // The local library manifest first: unreadable, nothing is written and the person is told nothing changed.
  try {
    ctl.library.check()
  } catch (e) {
    throw new BackupError('library', message(e))
  }
  const home = ctl.environment.home
  const records = Array.isArray(backup.manifest.stored) ? backup.manifest.stored.filter(isObj) : []
  // The connectors' files: their `~` goes back to this computer's home folder (R14), the AIs start them without a shell.
  const connectors = records.filter((r) => isObj(r.lever) && r.lever.mode === 'json' && typeof r.storedPath === 'string').map((r) => r.storedPath as string)
  const ofConnector = (p: string) => connectors.some((c) => p === c || p.startsWith(c + '/'))
  let folder: string
  try {
    folder = mkdtempSync(join(tempRoot, 'sa-restore-'))
  } catch (e) {
    throw new BackupError('files', message(e))
  }
  try {
    for (const f of backup.files) {
      let data = Buffer.from(f.data, 'base64')
      if (ofConnector(f.path)) {
        try {
          const value: unknown = JSON.parse(data.toString('utf8').replace(/^﻿/, ''))
          if (isObj(value)) data = Buffer.from(JSON.stringify(expandConnector(value, home), null, 2))
        } catch {
          // Not JSON: the library's import refuses that item on its own.
        }
      }
      const p = join(folder, ...f.path.split('/'))
      try {
        mkdirSync(dirname(p), { recursive: true })
        writeFileSync(p, data)
      } catch (e) {
        throw new BackupError('files', message(e))
      }
    }
    try {
      return ctl.importLibrary({ manifest: withRecords(backup.manifest, (r) => recordHere(ctl, r)), folder, profiles: backup.profiles }, { simulate })
    } catch (e) {
      // A simulation writes nothing; for real, a failure past the check above may come after items went in.
      throw new BackupError(simulate ? 'library' : 'partial', message(e))
    }
  } finally {
    try {
      removeTree(folder)
    } catch {
      // A temporary folder left behind does not undo what was restored.
    }
  }
}
