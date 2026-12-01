// specialist-agent abrir [itens...]: liga o agente local e abre o gerenciador numa janela do navegador.
// Na primeira vez (pelo npx), instala o agente na pasta do usuário, com atalhos e início automático.
import { join } from 'node:path'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { resolveTargets, suggest, type Unknown } from '@specialist-agent/core/resolve'
import type { Catalog } from '@specialist-agent/core/types'
import type { Flags } from '../args.ts'
import { abrirGerenciador } from '../agente/abrir.ts'
import { caminhos } from '../agente/caminhos.ts'
import { DIST, loadCliCatalog, versaoPacote } from '../context.ts'
import { BRAND, CLI, c, fail, say, tilde } from '../ui.ts'
import { reportUnknown } from './instalar.ts'

/**
 * Para onde a janela vai: combos e códigos SA- viram os ids dos itens, que é o que o gerenciador entende.
 * `de=terminal` faz o plano não dizer que o pedido veio do site.
 */
export function destinoAbrir(alvos: string[], catalogo: Catalog): { ir: string; unknown: Unknown[] } {
  if (!alvos.length) return { ir: '/', unknown: [] }
  const { ids, unknown } = resolveTargets(alvos, indexCatalog(catalogo))
  return { ir: '/?instalar=' + ids.map(encodeURIComponent).join(',') + '&de=terminal', unknown }
}

export async function cmdAbrir(alvos: string[], flags: Flags): Promise<number> {
  let ir = '/'
  if (alvos.length) {
    const catalogo = loadCliCatalog().catalog
    const destino = destinoAbrir(alvos, catalogo)
    if (destino.unknown.length) {
      reportUnknown(destino.unknown, (t) => suggest(t, catalogo))
      return 1
    }
    ir = destino.ir
  }
  return abrirEm(ir, flags)
}

/** Liga o agente se precisar e abre a janela em "ir" (o plano ou a confirmação de um pedido). */
export async function abrirEm(ir: string, flags: Flags): Promise<number> {
  const os = currentOS(process.platform)
  const cam = caminhos(os)
  say()
  const r = await abrirGerenciador({ os, c: cam, dist: DIST, versao: versaoPacote(), ir, janela: !flags.semJanela, semInstalar: !!process.env.SA_SEM_INSTALAR, dizer: (l) => say('  ' + l) })
  if (!r.ok) {
    if (r.motivo === 'sem-janela') fail(`  Este pacote não tem a janela do gerenciador. Gere com: npm run build -w ${CLI}`)
    else if (r.motivo === 'nao-desligou') fail('  Há um agente mais antigo no ar e não consegui desligá-lo. Feche-o pelo gerenciador e tente de novo.')
    else fail(`  O agente não ligou. Veja o registro em ${tilde(join(cam.logs, 'agente.log'))}`)
    return 1
  }
  say(c.green(`  ✓ ${BRAND} no ar em ${r.url}`) + c.dim(flags.semJanela ? '' : ' · abrindo o gerenciador'))
  if (r.instalou) say(c.dim(`  Para abrir de novo, use o atalho ${BRAND} do computador ou ${CLI} abrir.`))
  return 0
}
