// Taking skills to the web.
// Claude.ai has no API for another app to install, list or remove anything in the user's account.
// So the app generates the .zip of each skill (the folder with the SKILL.md), the user uploads it once in
// Personalizar > Skills, and the skill starts working on Claude.ai and on Claude Code on the web.
// The app keeps the list of what was taken, to generate it again after an update.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import type { Entry, WebExportResult, WebFile, WebRecord } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'
import { zipFiles } from './zip.ts'

export { crc32, zipFiles } from './zip.ts'

export const PASTA_WEB = 'Para a web'
const PULAR = new Set(['.git', 'node_modules', '__pycache__', '.DS_Store', '.venv', 'venv'])
const LIMITE = 30 * 1024 * 1024

interface WebDb {
  versao: number
  itens: Record<string, WebRecord>
}

// Files of a folder, without .git, node_modules and shortcuts.
function listar(dir: string) {
  const out: { path: string; size: number }[] = []
  const andar = (d: string) => {
    for (const n of readdirSync(d)) {
      if (PULAR.has(n)) continue
      const p = join(d, n)
      const st = lstatSync(p)
      if (st.isSymbolicLink()) continue
      if (st.isDirectory()) andar(p)
      else if (st.isFile()) out.push({ path: p, size: st.size })
    }
  }
  andar(dir)
  return out
}

// Only a .zip inside a 'Para a web' folder is deleted: the web.json registry may have been edited by hand.
const apagavel = (f: string) => f.toLowerCase().endsWith('.zip') && basename(dirname(f)) === PASTA_WEB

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

  function exportar(entry: Pick<Entry, 'key' | 'source' | 'path'> & Partial<Entry>): WebExportResult {
    const dirs = skillDirs(entry)
    if (!dirs.length) return { ok: false, code: 'sem-skill' }
    const pasta = join(ctx.base, PASTA_WEB)
    mkdirSync(pasta, { recursive: true })
    const arquivos: WebFile[] = []
    const db = load()
    // Two skills with the same folder (from different plugins, or a plugin and a standalone skill) do not share the .zip:
    // the name gets the item in parentheses. The item's own .zip files are reused when generating again.
    const deOutros = new Set(Object.values(db.itens).filter((r) => r.key !== entry.key).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    // A file that is already in the folder and is not a .zip of this same item (from the previous registry) belongs to the user: it is not overwritten.
    const doItem = new Set((db.itens[entry.key]?.files || []).map((x) => x.file.toLowerCase()))
    const ocupado = (alvo: string) =>
      deOutros.has(alvo.toLowerCase()) || arquivos.some((x) => x.file.toLowerCase() === alvo.toLowerCase()) || (existsSync(alvo) && !doItem.has(alvo.toLowerCase()))
    const rotulo = entry.key.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'
    const alvoPara = (nome: string) => {
      let alvo = join(pasta, nome + '.zip')
      for (let n = 1; ocupado(alvo); n++) alvo = join(pasta, `${nome} (${rotulo}${n > 1 ? ' ' + n : ''}).zip`)
      return alvo
    }
    // Measures everything before writing: a large skill does not leave a stray .zip from the previous ones.
    const listas = dirs.map((d) => ({ d, nome: basename(d), lista: listar(d) }))
    const grande = listas.find((x) => x.lista.reduce((n, f) => n + f.size, 0) > LIMITE)
    if (grande) return { ok: false, code: 'grande', name: grande.nome }
    // Builds all the .zip files in memory before writing: an unreadable file (EPERM) does not leave a stray .zip from the previous skills.
    const prontos = listas.map(({ d, nome, lista }) => ({ nome, zip: zipFiles(lista.map((f) => ({ name: nome + '/' + relative(d, f.path).split(sep).join('/'), data: readFileSync(f.path) })), now()) }))
    try {
      for (const { nome, zip } of prontos) {
        const alvo = alvoPara(nome)
        writeFileSync(alvo, zip)
        arquivos.push({ name: nome, file: alvo, size: zip.length })
      }
    } catch (e) {
      // Write failure (locked .zip): deletes what this generation created that is not from the previous registry, and throws again.
      for (const x of arquivos) {
        if (doItem.has(x.file.toLowerCase())) continue
        try {
          apagar(x.file)
        } catch {
          // locked: stays on disk
        }
      }
      throw e
    }
    // A .zip from the previous registry that the new generation no longer uses (name changed, skill left the plugin) becomes garbage: deletes it.
    const novos = new Set(arquivos.map((x) => x.file.toLowerCase()))
    for (const f of db.itens[entry.key]?.files || []) {
      if (novos.has(f.file.toLowerCase()) || deOutros.has(f.file.toLowerCase()) || !apagavel(f.file)) continue
      try {
        apagar(f.file)
      } catch {
        // locked file: stays on disk, only disappears from the list
      }
    }
    db.itens[entry.key] = { key: entry.key, name: entry.name || '', itemId: entry.itemId || null, files: arquivos, at: now().toISOString() }
    save(db)
    return { ok: true, files: arquivos, folder: pasta }
  }

  const list = () => Object.values(load().itens).sort((a, b) => String(b.at).localeCompare(String(a.at)))

  /** Removes from the list and deletes the .zip files; returns the new list. */
  function forget(key: string): WebRecord[] {
    const db = load()
    const it = db.itens[key]
    delete db.itens[key]
    save(db)
    const deOutros = new Set(Object.values(db.itens).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    for (const f of it?.files || []) {
      // A .zip that another item also lists (generated before this rule) stays on disk.
      if (deOutros.has(f.file.toLowerCase()) || !apagavel(f.file)) continue
      try {
        apagar(f.file)
      } catch {
        // locked file or no permission: only disappears from the list
      }
    }
    return list()
  }

  return { skillDirs, exportar, list, forget, get: (key: string) => load().itens[key] || null }
}
