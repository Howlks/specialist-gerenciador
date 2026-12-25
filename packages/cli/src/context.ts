// Where the terminal finds the catalog and the version, and how it updates the catalog with --update.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalogUrl, downloadCatalog, CatalogError, feedUrl, localizeCatalog } from '@specialist-agent/core/catalog'
import { loadCatalog, saveCache, type LoadedCatalog } from '@specialist-agent/core/node/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { BASE_DIR_NAME } from '@specialist-agent/core/plan'
import { claudePaths } from 'specialist-context'
import type { Flags } from './args.ts'
import { langOf, say as tx } from './lang.ts'
import { c, fmtDate, say, tilde, wrap } from './ui.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
// In the npm package, the catalog sits next to the file (dist/); in the repository, it uses the one at the root.
const IN_PACKAGE = join(HERE, 'catalog.json')
const CATALOG_PATH = existsSync(IN_PACKAGE) ? IN_PACKAGE : join(HERE, '..', '..', '..', 'catalog', 'catalog.json')
const USER_DIR = join(homedir(), '.specialist-agent')
const CACHE_PATH = join(USER_DIR, 'catalog.json')

/** Folder where the programs live: ~/SpecialistAgent. */
export const defaultBase = (home: string = homedir()) => join(home, BASE_DIR_NAME)

/** Claude Code's folder, as the context controller finds it: `CLAUDE_CONFIG_DIR` when set, otherwise ~/.claude. */
export const claudeDir = (home: string = homedir()) => claudePaths({ home, project: null, env: process.env, os: currentOS(process.platform) }).dir

/** dist folder of the package in use: the threads, the catalog, the icons and the manager window. */
export const DIST = HERE

/** Package version (x.y.z), the same as the agent's. */
export function packageVersion(): string {
  try {
    const v = (JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')) as { version?: string }).version
    if (v && /^\d+\.\d+\.\d+/.test(v)) return v
  } catch {
    // repository code: development version
  }
  return '0.0.0'
}

export function readVersion(): string {
  const file = join(HERE, '..', 'package.json')
  try {
    if (existsSync(file)) return 'v' + (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version
  } catch {
    // no package.json: development version
  }
  return tx('versão de desenvolvimento', 'development version')
}

/** The catalog that comes with the program, or the updated copy if it is newer. */
export const loadCliCatalog = (): LoadedCatalog => loadCatalog({ path: CATALOG_PATH, cachePath: CACHE_PATH, lang: langOf() })

export function catalogNote(res: LoadedCatalog): string {
  const when = tx(`dados de ${fmtDate(res.catalog.updatedAt)}`, `data from ${fmtDate(res.catalog.updatedAt)}`)
  return res.source === 'cache' ? tx(`${when}, cópia baixada em ${tilde(res.path)}`, `${when}, copy downloaded to ${tilde(res.path)}`) : when
}

/** Loads the catalog, with the texts in the terminal's language. With --update, downloads a new one first (never without asking). `log` gets the messages (`report --json`: stderr). */
export async function getCatalog(flags: Flags, log: (line: string) => void = say): Promise<LoadedCatalog> {
  let res = loadCliCatalog()
  if (res.cacheProblem) log(c.yellow(tx(`  A cópia baixada do catálogo (${tilde(res.cacheProblem)}) está com problema; usei a que vem com o programa.`, `  The downloaded copy of the catalog (${tilde(res.cacheProblem)}) has a problem; using the one that ships with the program.`)))
  const inLang = (r: LoadedCatalog): LoadedCatalog => ({ ...r, catalog: localizeCatalog(r.catalog, langOf()) })
  if (!flags.update) return inLang(res)
  const url = catalogUrl(res.catalog, process.env)
  if (!url) {
    log(c.yellow(wrap(tx('Não há endereço para baixar um catálogo novo. Defina a variável SPECIALIST_CATALOG_URL com um endereço https.', 'There is no address to download a new catalog from. Set the SPECIALIST_CATALOG_URL variable to an https address.'), 2)))
    return inLang(res)
  }
  // From the site, the catalog is checked against the sha256 in <site>/app.json; another address has no feed to check with.
  const fromEnv = Boolean(process.env.SPECIALIST_CATALOG_URL?.trim())
  if (fromEnv) log(c.yellow(tx('  Com SPECIALIST_CATALOG_URL, o catálogo baixado não é conferido com o app.json do site.', "  With SPECIALIST_CATALOG_URL, the downloaded catalog is not checked against the site's app.json.")))
  log(c.dim(tx(`  Baixando o catálogo de ${url}...`, `  Downloading the catalog from ${url}...`)))
  try {
    const { catalog, text } = await downloadCatalog(url, fromEnv ? { lang: langOf() } : { expectedSite: res.catalog.site, feedUrl: feedUrl(res.catalog) ?? undefined, lang: langOf() })
    saveCache(text, CACHE_PATH)
    res = { catalog, source: 'cache', path: CACHE_PATH }
    log(c.green(tx(`  ✓ Catálogo atualizado: ${catalog.items.length} projetos, dados de ${fmtDate(catalog.updatedAt)}.`, `  ✓ Catalog updated: ${catalog.items.length} projects, data from ${fmtDate(catalog.updatedAt)}.`)))
  } catch (err) {
    log(c.yellow(tx(`  Não consegui atualizar o catálogo: ${err instanceof Error ? err.message : String(err)}. Vou usar o que já está no computador.`, `  Could not update the catalog: ${err instanceof Error ? err.message : String(err)}. Using the one already on this computer.`)))
    if (err instanceof CatalogError) err.details.slice(0, 5).forEach((d) => log(c.dim('    - ' + d)))
    // Right after a publish the site's cache can serve the two files from different builds for some minutes (R11).
    if (err instanceof CatalogError && err.code === 'hash') log(c.dim(tx('  O site pode estar no meio de uma publicação: tente de novo em 15 minutos.', '  The site may be in the middle of a release: try again in 15 minutes.')))
  }
  return inLang(res)
}
