// Taking skills to the web.
// Claude.ai has no API for another app to install, list or remove anything in the user's account.
// So the app generates the .zip of each skill (the folder with the SKILL.md), the user uploads it once in
// Customize > Skills, and the skill starts working on Claude.ai and on Claude Code on the web.
// The app keeps the list of what was taken, with a content hash of each skill: when the installed skill changes
// after the upload (an update), the screen asks to send it again.
import { createHash } from 'node:crypto'
import { closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { remove } from 'specialist-context'
import { type Entry, type WebExportResult, type WebFile, type WebFileState, type WebRecord, isOtherAi } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readFrontmatter, readJson, writeJson } from './files.ts'
import { zipFiles } from './zip.ts'

export { crc32, zipFiles } from './zip.ts'

export const WEB_FOLDER = 'Para a web'
const SKIP = new Set(['.git', 'node_modules', '__pycache__', '.DS_Store', '.venv', 'venv'])
const LIMIT = 30 * 1024 * 1024

interface WebDb {
  version: number
  items: Record<string, WebRecord>
}

// Files of a folder, without .git, node_modules and shortcuts.
function listFiles(dir: string) {
  const out: { path: string; size: number }[] = []
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (SKIP.has(n)) continue
      const p = join(d, n)
      const st = lstatSync(p)
      if (st.isSymbolicLink()) continue
      if (st.isDirectory()) walk(p)
      else if (st.isFile()) out.push({ path: p, size: st.size })
    }
  }
  walk(dir)
  return out
}

// Only a .zip inside a 'Para a web' folder is deleted: the web.json registry may have been edited by hand.
const deletable = (f: string) => f.toLowerCase().endsWith('.zip') && basename(dirname(f)) === WEB_FOLDER

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

/** Content hash of a skill: SHA-256 over each file's path inside the folder and the SHA-256 of its bytes, in path order. */
export const contentHash = (files: { rel: string; sha: string }[]) =>
  sha256(
    [...files]
      .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
      .map((f) => `${f.rel}\0${f.sha}\n`)
      .join(''),
  )

/** A skill name Claude.ai accepts: lowercase letters, digits and single hyphens, up to 64 characters, without reserved words. */
export const validSkillName = (n: unknown): n is string => typeof n === 'string' && n.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(n) && !/anthropic|claude/.test(n)

/** The top folder inside the .zip: the SKILL.md `name` when valid, else the folder name (on-the-web.md R3). */
export function zipRoot(dir: string): string {
  const name = readFrontmatter(join(dir, 'SKILL.md'))?.name
  return validSkillName(name) ? name : basename(dir)
}

/** Path inside the skill folder, with "/" on every system (the same as inside the .zip). */
const relIn = (dir: string, path: string) => relative(dir, path).split(sep).join('/')

/** What the user sees for an uploaded skill: still the same, or changed since the upload. Never uploaded: `new`. */
export function fileState(f: Pick<WebFile, 'sentAt' | 'sentHash'>, current: string | null): WebFileState {
  if (!f.sentAt) return 'new'
  return f.sentHash && current && current !== f.sentHash ? 'changed' : 'sent'
}

export type Web = ReturnType<typeof createWeb>

type EntryOf = (key: string) => (Pick<Entry, 'key' | 'source' | 'path'> & Partial<Entry>) | null | undefined

export function createWeb(ctx: Pick<Ctx, 'data' | 'base'>, { now = () => new Date() } = {}) {
  const file = join(ctx.data, 'web.json')
  // Another format (an older version's, a hand edit) starts empty: the .zip files are built again.
  const load = (): WebDb => {
    const db = readJson<Partial<WebDb> | null>(file, null)
    return db?.version === 1 && db.items && typeof db.items === 'object' && !Array.isArray(db.items) ? (db as WebDb) : { version: 1, items: {} }
  }
  const save = (db: WebDb) => writeJson(file, db)
  // SHA-256 of each file already read, while its size and date stay the same: listing does not read every skill again.
  const known = new Map<string, { size: number; mtime: number; sha: string }>()

  // Size, date and content come from the same open file: the file cannot change between the check and the read.
  function fileSha(path: string, data?: Buffer) {
    const fd = openSync(path, 'r')
    try {
      const st = fstatSync(fd)
      const hit = known.get(path)
      if (!data && hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.sha
      const sha = sha256(data ?? readFileSync(fd))
      known.set(path, { size: st.size, mtime: st.mtimeMs, sha })
      return sha
    } finally {
      closeSync(fd)
    }
  }

  /** Content hash of the skill folder now, or null when it cannot be read. */
  function skillHash(dir: string): string | null {
    try {
      return contentHash(listFiles(dir).map((f) => ({ rel: relIn(dir, f.path), sha: fileSha(f.path) })))
    } catch {
      return null
    }
  }

  /** Skill folders of an installed item: the standalone skill or the skills inside a plugin. */
  function skillDirs(entry: Partial<Entry> | null | undefined): string[] {
    // A Cursor or Codex skill is not taken to Claude.ai (manager-across-ais.md R11).
    if (!entry || !entry.path || isOtherAi(entry)) return []
    const path = entry.path
    if (entry.source === 'skill') return existsSync(join(path, 'SKILL.md')) ? [path] : []
    if (entry.source === 'plugin') return (entry.inventory?.skills || []).map((s) => join(path, 'skills', s)).filter((d) => existsSync(join(d, 'SKILL.md')))
    return []
  }

  /**
   * The item's .zip files are all there and up to date: one per skill folder, in the current "Para a web" folder,
   * built from the same content the skill has now. A record from before the hash is never up to date.
   */
  function upToDate(dirs: string[], rec: WebRecord | undefined, folder: string) {
    if (!rec || rec.files.length !== dirs.length) return false
    return dirs.every((d) => {
      const f = rec.files.find((x) => x.name === basename(d))
      return !!f && !!f.hash && (f.root ?? f.name) === zipRoot(d) && dirname(f.file) === folder && existsSync(f.file) && f.hash === skillHash(d)
    })
  }

  /**
   * Builds the .zip of each skill of the item. With `onlyIfStale`, an item whose .zip files are all up to date is not
   * built again: the record comes back as it is. The upload mark ("Já enviei") of each skill carries over.
   */
  function exportSkills(entry: Pick<Entry, 'key' | 'source' | 'path'> & Partial<Entry>, { onlyIfStale = false } = {}): WebExportResult {
    const dirs = skillDirs(entry)
    if (!dirs.length) return { ok: false, code: 'no-skill' }
    const folder = join(ctx.base, WEB_FOLDER)
    const db = load()
    const previous = db.items[entry.key]
    if (onlyIfStale && upToDate(dirs, previous, folder)) return { ok: true, files: previous!.files, folder }
    mkdirSync(folder, { recursive: true })
    const files: WebFile[] = []
    // Two skills with the same folder (from different plugins, or a plugin and a standalone skill) do not share the .zip:
    // the name gets the item in parentheses. The item's own .zip files are reused when generating again.
    const fromOthers = new Set(Object.values(db.items).filter((r) => r.key !== entry.key).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    // A file that is already in the folder and is not a .zip of this same item (from the previous registry) belongs to the user: it is not overwritten.
    const ofItem = new Set((db.items[entry.key]?.files || []).map((x) => x.file.toLowerCase()))
    const busy = (target: string) =>
      fromOthers.has(target.toLowerCase()) || files.some((x) => x.file.toLowerCase() === target.toLowerCase()) || (existsSync(target) && !ofItem.has(target.toLowerCase()))
    const label = entry.key.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'
    const targetFor = (name: string) => {
      let target = join(folder, name + '.zip')
      for (let n = 1; busy(target); n++) target = join(folder, `${name} (${label}${n > 1 ? ' ' + n : ''}).zip`)
      return target
    }
    // Measures everything before writing: a large skill does not leave a stray .zip from the previous ones.
    const lists = dirs.map((d) => ({ d, name: basename(d), fileList: listFiles(d) }))
    const large = lists.find((x) => x.fileList.reduce((n, f) => n + f.size, 0) > LIMIT)
    if (large) return { ok: false, code: 'too-large', name: large.name }
    // Builds all the .zip files in memory before writing: an unreadable file (EPERM) does not leave a stray .zip from the previous skills.
    const ready = lists.map(({ d, name, fileList }) => {
      const read = fileList.map((f) => ({ rel: relIn(d, f.path), data: readFileSync(f.path), path: f.path }))
      const hash = contentHash(read.map((f) => ({ rel: f.rel, sha: fileSha(f.path, f.data) })))
      const root = zipRoot(d)
      return { name, root, hash, zip: zipFiles(read.map((f) => ({ name: root + '/' + f.rel, data: f.data })), now()) }
    })
    try {
      for (const { name, root, hash, zip } of ready) {
        const target = targetFor(name)
        writeFileSync(target, zip)
        // The upload mark stays with the skill: after an update the hash differs and the screen shows "Mudou desde o envio".
        const before = previous?.files.find((x) => x.name === name)
        files.push({ name, file: target, size: zip.length, hash, root, ...(before?.sentAt ? { sentAt: before.sentAt, sentHash: before.sentHash ?? before.hash ?? hash } : {}) })
      }
    } catch (e) {
      // Write failure (locked .zip): deletes what this generation created that is not from the previous registry, and throws again.
      for (const x of files) {
        if (ofItem.has(x.file.toLowerCase())) continue
        try {
          remove(x.file)
        } catch {
          // locked: stays on disk
        }
      }
      throw e
    }
    // A .zip from the previous registry that the new generation no longer uses (name changed, skill left the plugin) becomes garbage: deletes it.
    const added = new Set(files.map((x) => x.file.toLowerCase()))
    for (const f of db.items[entry.key]?.files || []) {
      if (added.has(f.file.toLowerCase()) || fromOthers.has(f.file.toLowerCase()) || !deletable(f.file)) continue
      try {
        remove(f.file)
      } catch {
        // locked file: stays on disk, only disappears from the list
      }
    }
    db.items[entry.key] = { key: entry.key, name: entry.name || '', itemId: entry.itemId || null, files: files, at: now().toISOString() }
    save(db)
    return { ok: true, files: files, folder: folder }
  }

  /** Content hash of the item's skill as installed now; null when the item or the skill is no longer installed. */
  const installedHash = (entryOf: EntryOf | undefined, key: string, name: string) => {
    const dir = skillDirs(entryOf?.(key)).find((d) => basename(d) === name)
    return dir ? skillHash(dir) : null
  }

  /**
   * The list, newest first. With `entryOf`, each uploaded skill carries its state: `sent` while the installed skill is
   * the one that was uploaded, `changed` once it changed (an update); never uploaded, `new`.
   */
  const list = (entryOf?: EntryOf): WebRecord[] =>
    Object.values(load().items)
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .map((r) => ({ ...r, files: r.files.map((f) => ({ ...f, state: fileState(f, f.sentAt ? installedHash(entryOf, r.key, f.name) : null) })) }))

  /**
   * "Já enviei": marks (or unmarks) the item's skills as uploaded to Claude.ai, with the content hash of the .zip
   * that went. A record from before the hash takes the installed skill's hash. Returns the new list.
   */
  function markSent(key: string, names: string[], on: boolean, entryOf?: EntryOf): WebRecord[] {
    const db = load()
    const rec = db.items[key]
    if (!rec) return list(entryOf)
    const at = now().toISOString()
    rec.files = rec.files.map((f) => {
      if (!names.includes(f.name)) return f
      const { sentAt: _at, sentHash: _hash, ...rest } = f
      if (!on) return rest
      const sentHash = f.hash || installedHash(entryOf, key, f.name)
      return { ...rest, sentAt: at, ...(sentHash ? { sentHash } : {}) }
    })
    save(db)
    return list(entryOf)
  }

  /** Removes from the list and deletes the .zip files (only the named skill's, with `name`); returns the new list. */
  function forget(key: string, name?: string | null, entryOf?: EntryOf): WebRecord[] {
    const db = load()
    const it = db.items[key]
    const gone = (it?.files || []).filter((f) => !name || f.name === name)
    if (it && name && gone.length < it.files.length) it.files = it.files.filter((f) => f.name !== name)
    else delete db.items[key]
    save(db)
    const fromOthers = new Set(Object.values(db.items).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    for (const f of gone) {
      // A .zip that another item also lists (generated before this rule) stays on disk.
      if (fromOthers.has(f.file.toLowerCase()) || !deletable(f.file)) continue
      try {
        remove(f.file)
      } catch {
        // locked file or no permission: only disappears from the list
      }
    }
    return list(entryOf)
  }

  return { skillDirs, skillHash, exportSkills, list, markSent, forget, get: (key: string) => load().items[key] || null }
}
