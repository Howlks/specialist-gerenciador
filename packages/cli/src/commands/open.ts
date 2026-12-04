// specialist-agent open [itens...]: starts the local agent and opens the manager in a browser window.
// The first time (via npx), installs the agent in the home folder, with shortcuts and autostart.
import { join } from 'node:path'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { resolveTargets, suggest, type Unknown } from '@specialist-agent/core/resolve'
import type { Catalog } from '@specialist-agent/core/types'
import { windowParameter } from '@specialist-agent/core/window-parameters'
import type { Flags } from '../args.ts'
import { openManager } from '../agent/open.ts'
import { agentPaths } from '../agent/paths.ts'
import { DIST, loadCliCatalog, packageVersion } from '../context.ts'
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'
import { reportUnknown } from './install.ts'

/**
 * Where the window goes: combos and SA- codes become the item ids, which is what the manager understands.
 * The `from` parameter (`terminal`) makes the plan not say the request came from the site.
 */
export function openDestination(targets: string[], catalog: Catalog): { goTo: string; unknown: Unknown[] } {
  if (!targets.length) return { goTo: '/', unknown: [] }
  const { ids, unknown } = resolveTargets(targets, indexCatalog(catalog))
  return { goTo: `/?${windowParameter('install')}=${ids.map(encodeURIComponent).join(',')}&${windowParameter('from')}=terminal`, unknown }
}

export async function cmdOpen(targets: string[], flags: Flags): Promise<number> {
  let goTo = '/'
  if (targets.length) {
    const catalog = loadCliCatalog().catalog
    const destination = openDestination(targets, catalog)
    if (destination.unknown.length) {
      reportUnknown(destination.unknown, (t) => suggest(t, catalog))
      return 1
    }
    goTo = destination.goTo
  }
  return openAt(goTo, flags)
}

/** Starts the agent if needed and opens the window at `goTo` (the plan or the confirmation of a request). */
export async function openAt(goTo: string, flags: Flags): Promise<number> {
  const os = currentOS(process.platform)
  const paths = agentPaths(os)
  say()
  const r = await openManager({ os, c: paths, dist: DIST, version: packageVersion(), goTo, window: !flags.noWindow, noInstall: !!process.env.SA_SEM_INSTALAR, say: (l) => say('  ' + l) })
  if (!r.ok) {
    if (r.reason === 'no-window') fail(`  Este pacote não tem a janela do gerenciador. Gere com: npm run build -w ${CLI}`)
    else if (r.reason === 'not-stopped') fail('  Há um agente mais antigo no ar e não consegui desligá-lo. Feche-o pelo gerenciador e tente de novo.')
    else fail(`  O agente não ligou. Veja o registro em ${tilde(join(paths.logs, 'agente.log'))}`)
    return 1
  }
  say(c.green(`  ✓ ${BRAND} no ar em ${r.url}`) + c.dim(flags.noWindow ? '' : ' · abrindo o gerenciador'))
  if (r.installed) say(c.dim(`  Para abrir de novo, use o atalho ${BRAND} do computador ou ${CLI} open.`))
  return 0
}
