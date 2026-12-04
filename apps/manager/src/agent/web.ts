// Taking skills to the web.
// Claude.ai has no API for another app to install, list or remove anything in the user's account.
// So the app generates the .zip of each skill (the folder with the SKILL.md), the user uploads it once in
// Personalizar > Skills, and the skill starts working on Claude.ai and on Claude Code on the web.
// The app keeps the list of what was taken, to generate it again after an update.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { remove } from 'specialist-context'
import type { Entry, WebExportResult, WebFile, WebRecord } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'
import { zipFiles } from './zip.ts'

export { crc32, zipFiles } from './zip.ts'

export const WEB_FOLDER = 'Para a web'
const SKIP = new Set(['.git', 'node_modules', '__pycache__', '.DS_Store', '.venv', 'venv'])
const LIMIT = 30 * 1024 * 1024

interface WebDb {
  versao: number
  itens: Record<string, WebRecord>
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

export type Web = ReturnType<typeof createWeb>

export function createWeb(ctx: Pick<Ctx, 'data' | 'base'>, { now = () => new Date() } = {}) {
  const file = join(ctx.data, 'web.json')
  const load = (): WebDb => readJson<WebDb | null>(file, null) || { versao: 1, itens: {} }
  const save = (db: WebDb) => writeJson(file, db)

  /** Skill folders of an installed item: the standalone skill or the skills inside a plugin. */
  function skillDirs(entry: Partial<Entry> | null | undefined): string[] {
    if (!entry || !entry.path) return []
    const path = entry.path
    if (entry.source === 'skill') return existsSync(join(path, 'SKILL.md')) ? [path] : []
    if (entry.source === 'plugin') return (entry.inventory?.skills || []).map((s) => join(path, 'skills', s)).filter((d) => existsSync(join(d, 'SKILL.md')))
    return []
  }

  function exportSkills(entry: Pick<Entry, 'key' | 'source' | 'path'> & Partial<Entry>): WebExportResult {
    const dirs = skillDirs(entry)
    if (!dirs.length) return { ok: false, code: 'no-skill' }
    const folder = join(ctx.base, WEB_FOLDER)
    mkdirSync(folder, { recursive: true })
    const files: WebFile[] = []
    const db = load()
    // Two skills with the same folder (from different plugins, or a plugin and a standalone skill) do not share the .zip:
    // the name gets the item in parentheses. The item's own .zip files are reused when generating again.
    const fromOthers = new Set(Object.values(db.itens).filter((r) => r.key !== entry.key).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    // A file that is already in the folder and is not a .zip of this same item (from the previous registry) belongs to the user: it is not overwritten.
    const ofItem = new Set((db.itens[entry.key]?.files || []).map((x) => x.file.toLowerCase()))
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
    const ready = lists.map(({ d, name, fileList }) => ({ nome: name, zip: zipFiles(fileList.map((f) => ({ name: name + '/' + relative(d, f.path).split(sep).join('/'), data: readFileSync(f.path) })), now()) }))
    try {
      for (const { nome, zip } of ready) {
        const target = targetFor(nome)
        writeFileSync(target, zip)
        files.push({ name: nome, file: target, size: zip.length })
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
    for (const f of db.itens[entry.key]?.files || []) {
      if (added.has(f.file.toLowerCase()) || fromOthers.has(f.file.toLowerCase()) || !deletable(f.file)) continue
      try {
        remove(f.file)
      } catch {
        // locked file: stays on disk, only disappears from the list
      }
    }
    db.itens[entry.key] = { key: entry.key, name: entry.name || '', itemId: entry.itemId || null, files: files, at: now().toISOString() }
    save(db)
    return { ok: true, files: files, folder: folder }
  }

  const list = () => Object.values(load().itens).sort((a, b) => String(b.at).localeCompare(String(a.at)))

  /** Removes from the list and deletes the .zip files; returns the new list. */
  function forget(key: string): WebRecord[] {
    const db = load()
    const it = db.itens[key]
    delete db.itens[key]
    save(db)
    const fromOthers = new Set(Object.values(db.itens).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    for (const f of it?.files || []) {
      // A .zip that another item also lists (generated before this rule) stays on disk.
      if (fromOthers.has(f.file.toLowerCase()) || !deletable(f.file)) continue
      try {
        remove(f.file)
      } catch {
        // locked file or no permission: only disappears from the list
      }
    }
    return list()
  }

  return { skillDirs, exportSkills, list, forget, get: (key: string) => load().itens[key] || null }
}
