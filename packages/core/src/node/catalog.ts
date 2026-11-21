// Catálogo no disco (só no Node): ler, preferir a cópia atualizada e salvar o cache.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { CatalogError, parseCatalogText } from '../catalog.ts'
import type { Catalog } from '../types.ts'

export function readCatalogFile(path: string, opts: { checarFuturo?: boolean } = {}): Catalog {
  if (!existsSync(path)) throw new CatalogError(`não achei o catálogo em ${path}`)
  return parseCatalogText(readFileSync(path, 'utf8'), 'o catálogo', opts)
}

export interface LoadedCatalog {
  catalog: Catalog
  source: 'pacote' | 'cache'
  path: string
  cacheProblem?: string
}

/**
 * Usa o catálogo que vem com o programa. Uma cópia baixada depois só entra no lugar
 * quando é igual ou mais nova.
 */
export function loadCatalog({ path, cachePath }: { path: string; cachePath?: string | null }): LoadedCatalog {
  const bundled = readCatalogFile(path)
  const result: LoadedCatalog = { catalog: bundled, source: 'pacote', path }
  if (cachePath && existsSync(cachePath)) {
    try {
      const cached = readCatalogFile(cachePath, { checarFuturo: true })
      if (String(cached.atualizadoEm || '') >= String(bundled.atualizadoEm || '')) {
        return { catalog: cached, source: 'cache', path: cachePath }
      }
    } catch {
      result.cacheProblem = cachePath
    }
  }
  return result
}

/** Grava o cache de forma atômica (arquivo temporário e troca). */
export function saveCache(text: string, cachePath: string): void {
  mkdirSync(dirname(cachePath), { recursive: true })
  const tmp = cachePath + '.tmp'
  writeFileSync(tmp, text)
  renameSync(tmp, cachePath)
}
