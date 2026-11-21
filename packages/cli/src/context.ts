// Onde o terminal acha o catálogo e a versão, e como atualiza o catálogo com --atualizar.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalogUrl, downloadCatalog, CatalogError } from '@specialist-agent/core/catalog'
import { loadCatalog, saveCache, type LoadedCatalog } from '@specialist-agent/core/node/catalog'
import { BASE_DIR_NAME } from '@specialist-agent/core/plan'
import type { Flags } from './args.ts'
import { c, fmtDate, say, tilde, wrap } from './ui.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
// No pacote do npm, o catálogo fica ao lado do arquivo (dist/); no repositório, usa o da raiz.
const NO_PACOTE = join(HERE, 'catalog.json')
const CATALOG_PATH = existsSync(NO_PACOTE) ? NO_PACOTE : join(HERE, '..', '..', '..', 'catalog', 'catalog.json')
const USER_DIR = join(homedir(), '.specialist-agent')
const CACHE_PATH = join(USER_DIR, 'catalog.json')

/** Pasta onde os programas ficam: ~/SpecialistAgent. */
export const defaultBase = (home: string = homedir()) => join(home, BASE_DIR_NAME)

/** Pasta dist do pacote em uso: as threads, o catálogo, os ícones e a janela do gerenciador. */
export const DIST = HERE

/** Versão do pacote (x.y.z), a mesma do agente. */
export function versaoPacote(): string {
  try {
    const v = (JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')) as { version?: string }).version
    if (v && /^\d+\.\d+\.\d+/.test(v)) return v
  } catch {
    // código do repositório: versão de desenvolvimento
  }
  return '0.0.0'
}

export function readVersion(): string {
  const file = join(HERE, '..', 'package.json')
  try {
    if (existsSync(file)) return 'v' + (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version
  } catch {
    // sem package.json: versão de desenvolvimento
  }
  return 'versão de desenvolvimento'
}

/** O catálogo que vem com o programa, ou a cópia atualizada se for mais nova. */
export const loadCliCatalog = (): LoadedCatalog => loadCatalog({ path: CATALOG_PATH, cachePath: CACHE_PATH })

export function catalogNote(res: LoadedCatalog): string {
  const when = `dados de ${fmtDate(res.catalog.atualizadoEm)}`
  return res.source === 'cache' ? `${when}, cópia baixada em ${tilde(res.path)}` : when
}

/** Carrega o catálogo. Com --atualizar, baixa um novo antes (nunca sem pedir). */
export async function getCatalog(flags: Flags): Promise<LoadedCatalog> {
  let res = loadCliCatalog()
  if (res.cacheProblem) say(c.yellow(`  A cópia baixada do catálogo (${tilde(res.cacheProblem)}) está com problema; usei a que vem com o programa.`))
  if (!flags.atualizar) return res
  const url = catalogUrl(res.catalog, process.env)
  if (!url) {
    say(c.yellow(wrap('Não há endereço para baixar um catálogo novo. Defina a variável SPECIALIST_CATALOG_URL com um endereço https.', 2)))
    return res
  }
  say(c.dim(`  Baixando o catálogo de ${url}...`))
  try {
    const { catalog, text } = await downloadCatalog(url, { siteEsperado: process.env.SPECIALIST_CATALOG_URL?.trim() ? undefined : res.catalog.site })
    saveCache(text, CACHE_PATH)
    res = { catalog, source: 'cache', path: CACHE_PATH }
    say(c.green(`  ✓ Catálogo atualizado: ${catalog.itens.length} projetos, dados de ${fmtDate(catalog.atualizadoEm)}.`))
  } catch (err) {
    say(c.yellow(`  Não consegui atualizar o catálogo: ${err instanceof Error ? err.message : String(err)}. Vou usar o que já está no computador.`))
    if (err instanceof CatalogError) err.details.slice(0, 5).forEach((d) => say(c.dim('    - ' + d)))
  }
  return res
}
