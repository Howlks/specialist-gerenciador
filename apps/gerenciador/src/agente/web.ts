// Levar skills para a web.
// O Claude.ai não tem API para outro app instalar, listar ou remover nada na conta da pessoa.
// Então o app gera o .zip de cada skill (a pasta com o SKILL.md), a pessoa envia uma vez em
// Personalizar > Skills, e a skill passa a valer no Claude.ai e no Claude Code na web.
// O app guarda a lista do que foi levado, para gerar de novo depois de uma atualização.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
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

// Arquivos de uma pasta, sem .git, node_modules e atalhos.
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

export type Web = ReturnType<typeof createWeb>

export function createWeb(ctx: Pick<Ctx, 'data' | 'base'>, { now = () => new Date() } = {}) {
  const file = join(ctx.data, 'web.json')
  const load = (): WebDb => readJson<WebDb | null>(file, null) || { versao: 1, itens: {} }
  const save = (db: WebDb) => writeJson(file, db)

  /** Pastas de skill de um item instalado: a skill solta ou as skills de dentro de um plugin. */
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
    // Duas skills com a mesma pasta (de plugins diferentes, ou um plugin e uma skill solta) não dividem o .zip:
    // o nome ganha o item entre parênteses. Os .zip do próprio item são reaproveitados ao gerar de novo.
    const deOutros = new Set(Object.values(db.itens).filter((r) => r.key !== entry.key).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    const ocupado = (alvo: string) => deOutros.has(alvo.toLowerCase()) || arquivos.some((x) => x.file.toLowerCase() === alvo.toLowerCase())
    const rotulo = entry.key.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'
    const alvoPara = (nome: string) => {
      let alvo = join(pasta, nome + '.zip')
      for (let n = 1; ocupado(alvo); n++) alvo = join(pasta, `${nome} (${rotulo}${n > 1 ? ' ' + n : ''}).zip`)
      return alvo
    }
    for (const d of dirs) {
      const nome = basename(d)
      const lista = listar(d)
      if (lista.reduce((n, f) => n + f.size, 0) > LIMITE) return { ok: false, code: 'grande', name: nome }
      const zip = zipFiles(lista.map((f) => ({ name: nome + '/' + relative(d, f.path).split(sep).join('/'), data: readFileSync(f.path) })), now())
      const alvo = alvoPara(nome)
      writeFileSync(alvo, zip)
      arquivos.push({ name: nome, file: alvo, size: zip.length })
    }
    db.itens[entry.key] = { key: entry.key, name: entry.name || '', itemId: entry.itemId || null, files: arquivos, at: now().toISOString() }
    save(db)
    return { ok: true, files: arquivos, folder: pasta }
  }

  const list = () => Object.values(load().itens).sort((a, b) => String(b.at).localeCompare(String(a.at)))

  /** Tira da lista e apaga os .zip; devolve a lista nova. */
  function forget(key: string): WebRecord[] {
    const db = load()
    const it = db.itens[key]
    delete db.itens[key]
    save(db)
    const deOutros = new Set(Object.values(db.itens).flatMap((r) => r.files.map((x) => x.file.toLowerCase())))
    for (const f of it?.files || []) {
      // .zip que outro item também lista (gerado antes desta regra) fica no disco.
      if (deOutros.has(f.file.toLowerCase())) continue
      try {
        rmSync(f.file, { force: true })
      } catch {
        // arquivo preso ou sem permissão: some só da lista
      }
    }
    return list()
  }

  return { skillDirs, exportar, list, forget, get: (key: string) => load().itens[key] || null }
}
