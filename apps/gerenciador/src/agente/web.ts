// Levar skills para a web.
// O Claude.ai não tem API para outro app instalar, listar ou remover nada na conta da pessoa.
// Então o app gera o .zip de cada skill (a pasta com o SKILL.md), a pessoa envia uma vez em
// Personalizar > Skills, e a skill passa a valer no Claude.ai e no Claude Code na web.
// O app guarda a lista do que foi levado, para gerar de novo depois de uma atualização.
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

// Só se apaga .zip dentro de uma pasta 'Para a web': o registro do web.json pode ter sido editado à mão.
const apagavel = (f: string) => f.toLowerCase().endsWith('.zip') && basename(dirname(f)) === PASTA_WEB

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
    // Arquivo que já está na pasta e não é um .zip deste mesmo item (do registro anterior) é da pessoa: não se regrava.
    const doItem = new Set((db.itens[entry.key]?.files || []).map((x) => x.file.toLowerCase()))
    const ocupado = (alvo: string) =>
      deOutros.has(alvo.toLowerCase()) || arquivos.some((x) => x.file.toLowerCase() === alvo.toLowerCase()) || (existsSync(alvo) && !doItem.has(alvo.toLowerCase()))
    const rotulo = entry.key.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'item'
    const alvoPara = (nome: string) => {
      let alvo = join(pasta, nome + '.zip')
      for (let n = 1; ocupado(alvo); n++) alvo = join(pasta, `${nome} (${rotulo}${n > 1 ? ' ' + n : ''}).zip`)
      return alvo
    }
    // Mede tudo antes de gravar: uma skill grande não deixa .zip solto das anteriores.
    const listas = dirs.map((d) => ({ d, nome: basename(d), lista: listar(d) }))
    const grande = listas.find((x) => x.lista.reduce((n, f) => n + f.size, 0) > LIMITE)
    if (grande) return { ok: false, code: 'grande', name: grande.nome }
    // Monta todos os .zip na memória antes de gravar: arquivo ilegível (EPERM) não deixa .zip solto das skills anteriores.
    const prontos = listas.map(({ d, nome, lista }) => ({ nome, zip: zipFiles(lista.map((f) => ({ name: nome + '/' + relative(d, f.path).split(sep).join('/'), data: readFileSync(f.path) })), now()) }))
    try {
      for (const { nome, zip } of prontos) {
        const alvo = alvoPara(nome)
        writeFileSync(alvo, zip)
        arquivos.push({ name: nome, file: alvo, size: zip.length })
      }
    } catch (e) {
      // Falha na gravação (.zip preso): apaga o que esta geração criou e não é do registro anterior, e lança de novo.
      for (const x of arquivos) {
        if (doItem.has(x.file.toLowerCase())) continue
        try {
          apagar(x.file)
        } catch {
          // preso: fica no disco
        }
      }
      throw e
    }
    // .zip do registro anterior que a nova geração não usa mais (nome mudou, skill saiu do plugin) vira lixo: apaga.
    const novos = new Set(arquivos.map((x) => x.file.toLowerCase()))
    for (const f of db.itens[entry.key]?.files || []) {
      if (novos.has(f.file.toLowerCase()) || deOutros.has(f.file.toLowerCase()) || !apagavel(f.file)) continue
      try {
        apagar(f.file)
      } catch {
        // arquivo preso: fica no disco, some só da lista
      }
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
      if (deOutros.has(f.file.toLowerCase()) || !apagavel(f.file)) continue
      try {
        apagar(f.file)
      } catch {
        // arquivo preso ou sem permissão: some só da lista
      }
    }
    return list()
  }

  return { skillDirs, exportar, list, forget, get: (key: string) => load().itens[key] || null }
}
