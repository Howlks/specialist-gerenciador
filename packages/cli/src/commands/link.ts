// specialist-agent link <specialist-agent://...>: what the system runs when the user clicks Install or Remove
// on the site. Checks the link against the allowlist, starts the agent if it is stopped and opens the manager
// with the plan (install) or the confirmation (remove and disable). Nothing is done without the user confirming in the window.
import { indexCatalog } from '@specialist-agent/core/catalog'
import { caminhoDoPedido, lerLink } from '@specialist-agent/core/link'
import { type Flags, UsageError } from '../args.ts'
import { loadCliCatalog } from '../context.ts'
import { c, fail, say } from '../ui.ts'
import { abrirEm } from './abrir.ts'

export async function cmdLink(rest: string[], flags: Flags): Promise<number> {
  // Exactly one argument: any leftover (broken quotes, glued flags) refuses the whole request.
  if (rest.length !== 1) throw new UsageError('O comando link recebe só um endereço specialist-agent://.')
  const pedido = lerLink(rest[0], indexCatalog(loadCliCatalog().catalog))
  if (!pedido) {
    fail('  Link inválido: só vale specialist-agent://instalar, remover ou desligar, com itens do catálogo, combo:<id> ou um código SA-.')
    return 1
  }
  say(c.dim(`  Pedido do site (${pedido.acao}): ${pedido.ids.join(', ')}. Confira e confirme no gerenciador.`))
  return abrirEm(caminhoDoPedido(pedido), flags)
}
