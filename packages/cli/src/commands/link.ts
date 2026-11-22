// specialist-gerenciador link <specialist-agent://...>: o que o sistema roda quando a pessoa clica em Instalar ou Remover
// no site. Confere o link pela lista permitida, liga o agente se ele estiver parado e abre o gerenciador
// com o plano (instalar) ou a confirmação (remover e desligar). Nada é feito sem a pessoa confirmar na janela.
import { indexCatalog } from '@specialist-agent/core/catalog'
import { caminhoDoPedido, lerLink } from '@specialist-agent/core/link'
import { type Flags, UsageError } from '../args.ts'
import { loadCliCatalog } from '../context.ts'
import { c, fail, say } from '../ui.ts'
import { abrirEm } from './abrir.ts'

export async function cmdLink(rest: string[], flags: Flags): Promise<number> {
  // Exatamente um argumento: qualquer sobra (aspas quebradas, opções coladas) recusa o pedido inteiro.
  if (rest.length !== 1) throw new UsageError('O comando link recebe só um endereço specialist-agent://.')
  const pedido = lerLink(rest[0], indexCatalog(loadCliCatalog().catalog))
  if (!pedido) {
    fail('  Link inválido: só vale specialist-agent://instalar, remover ou desligar, com itens do catálogo, combo:<id> ou um código SA-.')
    return 1
  }
  say(c.dim(`  Pedido do site (${pedido.acao}): ${pedido.ids.join(', ')}. Confira e confirme no gerenciador.`))
  return abrirEm(caminhoDoPedido(pedido), flags)
}
