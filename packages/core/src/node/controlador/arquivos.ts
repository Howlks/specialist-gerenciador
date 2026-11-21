// Arquivos do controlador: JSON e texto gravados de forma atômica, mover sem apagar e listar pastas.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'

export function lerTexto(arquivo: string): string | null {
  try {
    return readFileSync(arquivo, 'utf8')
  } catch {
    return null
  }
}

export function lerJson<T>(arquivo: string, padrao: T): T {
  const t = lerTexto(arquivo)
  if (t === null) return padrao
  try {
    return JSON.parse(t.replace(/^﻿/, '')) as T
  } catch {
    return padrao
  }
}

/** Grava num temporário e troca de nome: nunca deixa o arquivo pela metade. */
export function gravarTexto(arquivo: string, texto: string): void {
  mkdirSync(dirname(arquivo), { recursive: true })
  const tmp = `${arquivo}.${process.pid}.sa-tmp`
  writeFileSync(tmp, texto)
  renameSync(tmp, arquivo)
}

export const gravarJson = (arquivo: string, dados: unknown) => gravarTexto(arquivo, JSON.stringify(dados, null, 2) + '\n')

export function ehPasta(p: string): boolean {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

export function existe(p: string): boolean {
  try {
    lstatSync(p)
    return true
  } catch {
    return false
  }
}

/** Pastas (e atalhos para pastas) dentro de dir, sem as ocultas. */
export function listarPastas(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && (d.isDirectory() || (d.isSymbolicLink() && ehPasta(join(dir, d.name)))))
      .map((d) => d.name)
      .sort()
  } catch {
    return []
  }
}

/** Arquivos com a extensão, procurando nas subpastas (caminhos completos). */
export function listarArquivos(dir: string, ext: string, recursivo = true, nivel = 0): string[] {
  let entradas
  try {
    entradas = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const out: string[] = []
  for (const d of entradas.sort((a, b) => a.name.localeCompare(b.name))) {
    if (d.name.startsWith('.')) continue
    const p = join(dir, d.name)
    if (d.isFile() && extname(d.name).toLowerCase() === ext) out.push(p)
    else if (recursivo && nivel < 4 && (d.isDirectory() || (d.isSymbolicLink() && ehPasta(p)))) out.push(...listarArquivos(p, ext, true, nivel + 1))
  }
  return out
}

/** Um caminho que ainda não existe: o próprio, ou com -2, -3... antes da extensão. */
export function caminhoLivre(p: string): string {
  if (!existe(p)) return p
  const ext = extname(p)
  const base = p.slice(0, p.length - ext.length)
  for (let n = 2; ; n++) if (!existe(`${base}-${n}${ext}`)) return `${base}-${n}${ext}`
}

/** Move arquivo ou pasta (atalho vai como atalho). Em outro disco, copia e só então tira a origem. */
export function mover(de: string, para: string): void {
  if (existe(para)) throw new Error(`já existe: ${para}`)
  mkdirSync(dirname(para), { recursive: true })
  try {
    renameSync(de, para)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
    cpSync(de, para, { recursive: true, verbatimSymlinks: true })
    rmSync(de, { recursive: true, force: true })
  }
}

export const nomeSeguro = (s: string) => basename(s).replace(/[^\w.@-]+/g, '_').slice(0, 120) || 'item'
