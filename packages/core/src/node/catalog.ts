// Catalog on disk (Node only): read, prefer the updated copy and save the cache.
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
 * Uses the catalog that ships with the program. A copy downloaded later only takes its place
 * when it is the same or newer.
 */
export function loadCatalog({ path, cachePath }: { path: string; cachePath?: string | null }): LoadedCatalog {
  const bundled = readCatalogFile(path)
  const result: LoadedCatalog = { catalog: bundled, source: 'pacote', path }
  if (cachePath && existsSync(cachePath)) {
    try {
      const cached = readCatalogFile(cachePath, { checarFuturo: true })
      // Compared as dates, not as text: the same instant can be written with or without milliseconds or with an offset.
      if ((Date.parse(cached.atualizadoEm || '') || 0) >= (Date.parse(bundled.atualizadoEm || '') || 0)) {
        return { catalog: cached, source: 'cache', path: cachePath }
      }
    } catch {
      result.cacheProblem = cachePath
    }
  }
  return result
}

/** Writes the cache atomically (temporary file and swap). */
export function saveCache(text: string, cachePath: string): void {
  mkdirSync(dirname(cachePath), { recursive: true })
  const tmp = cachePath + '.tmp'
  writeFileSync(tmp, text)
  renameSync(tmp, cachePath)
}
