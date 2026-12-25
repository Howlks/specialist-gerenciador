// specialist-agent link <specialist-agent://...>: what the system runs when the user clicks Install or Remove
// on the site. Checks the link against the allowlist, starts the agent if it is stopped and opens the manager
// with the plan (install) or the confirmation (remove and disable). Nothing is done without the user confirming in the window.
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { requestPath, readLink } from '@specialist-agent/core/link'
import { type Flags, UsageError } from '../args.ts'
import { loadCliCatalog } from '../context.ts'
import { stopBeforeManager } from '../policy.ts'
import { c, fail, say } from '../ui.ts'
import { openAt } from './open.ts'
import { say as tx } from '../lang.ts'

export async function cmdLink(rest: string[], flags: Flags): Promise<number> {
  // Exactly one argument: any leftover (broken quotes, glued flags) refuses the whole request.
  if (rest.length !== 1) throw new UsageError(tx('O comando link recebe só um endereço specialist-agent://.', 'The link command takes a single specialist-agent:// address.'))
  // A link comes from outside this computer: it never reaches the private catalog.
  const { publicCatalog } = loadCliCatalog()
  const index = indexCatalog(publicCatalog)
  // What is installed can leave or be turned off even when only a newer app installs it (core/catalog-validate-download.md R26).
  const installed = readLink(rest[0], indexCatalog(withNewer(publicCatalog)))
  const request = readLink(rest[0], index) ?? (installed && installed.action !== 'install' ? installed : null)
  if (!request) {
    fail(tx('  Link inválido: só vale specialist-agent://install, remove ou disable, com itens do catálogo, combo:<id> ou um código SA-.', '  Invalid link: only specialist-agent://install, remove or disable work, with catalog items, combo:<id> or an SA- code.'))
    return 1
  }
  if (request.action === 'install' && stopBeforeManager(request.ids, index)) return 1
  say(c.dim(tx(`  Pedido do site (${request.action}): ${request.ids.join(', ')}. Confira e confirme no gerenciador.`, `  Request from the site (${request.action}): ${request.ids.join(', ')}. Check it and confirm in the manager.`)))
  return openAt(requestPath(request), flags)
}
