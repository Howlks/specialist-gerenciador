// specialist-agent library: stashes items outside the context (~/.specialist-agent/biblioteca) and restores them when you want.
// Nothing is deleted: each item goes with its way back in the manifest.
import { formatarTokens } from '@specialist-agent/core/controlador/tokens'
import { NOME_IA, type IA, type ItemContexto } from '@specialist-agent/core/controlador/tipos'
import type { Controlador, ResultadoMudanca } from '@specialist-agent/core/node/controlador/controlador'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { abrirControlador, lerIa } from '../controlador.ts'
import { LEGACY_LIBRARY_ACTIONS } from '../legacy-names.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'

const nomes = (lista: readonly ItemContexto[], max = 12) => {
  const n = lista.map((i) => i.nome)
  return n.length > max ? `${n.slice(0, max).join(', ')} e mais ${n.length - max}` : n.join(', ')
}

/** Shows what changed (or would change, with --dry-run). */
export function mostrarMudanca(r: ResultadoMudanca): void {
  const titulo = r.perfil ? `Perfil ${c.bold(r.perfil)} no ${NOME_IA[r.ia]}` : NOME_IA[r.ia]
  say()
  say(`  ${titulo}${r.simulado ? c.dim('  (simulação: nada mudou)') : ''}`)
  if (r.ligar.length) say(wrap(`${c.green('Liga')} (${r.ligar.length}): ${nomes(r.ligar)}`, 4))
  if (r.guardar.length) say(wrap(`${c.cyan('Guarda')} (${r.guardar.length}): ${nomes(r.guardar)}`, 4))
  if (r.fixos.length) say(wrap(c.dim(`Ficam (fixos ou com hooks): ${nomes(r.fixos)}`), 4))
  if (!r.ligar.length && !r.guardar.length) say(c.dim('    Nada a mudar.'))
  for (const e of r.erros) say(c.yellow(`    ! ${e.id}: ${e.erro}`))
  for (const x of r.roteador) say(c.dim(`    roteador: ${x.startsWith('- ') ? 'tirei ' + tilde(x.slice(2)) : tilde(x)}`))
  if (r.economia) say(`    ${r.economia > 0 ? c.green(`~${formatarTokens(r.economia)} tokens a menos`) : `~${formatarTokens(-r.economia)} tokens a mais`} por conversa.`)
  if (r.reiniciar && !r.simulado && (r.ligar.length || r.guardar.length)) say(c.dim(`    Conectores MCP, plugins e agentes mudam numa sessão nova do ${NOME_IA[r.ia]}.`))
}

function listar(ctl: Controlador, ias: readonly IA[]): number {
  let total = 0
  say()
  say(`  ${c.bold('Biblioteca')} ${c.dim(tilde(ctl.biblioteca.pasta))}`)
  for (const ia of ias) {
    const guardados = ctl.universo(ia).filter((i) => i.naBiblioteca)
    total += guardados.length
    if (!guardados.length) continue
    say()
    say(`  ${NOME_IA[ia]}`)
    for (const i of guardados) say(`    ${i.id.padEnd(48)} ${c.dim('~' + formatarTokens(i.custo ?? 0) + ' tokens')}`)
  }
  if (!total) say(c.dim('    Vazia. Tudo o que está instalado carrega em toda conversa.'))
  say()
  say(c.dim(`  Guardar:  ${CLI} library store <id ou nome> [--ai claude]   (ids em: ${CLI} context)`))
  say(c.dim(`  Devolver: ${CLI} library return <id ou nome>   ou   --all`))
  say()
  return 0
}

export type LibraryAction = 'store' | 'return' | 'router' | 'list'

/** The English actions (`add` is an English alias of `store`) and the hidden Portuguese ones. */
export const LIBRARY_ACTIONS: Readonly<Record<string, LibraryAction>> = {
  ...LEGACY_LIBRARY_ACTIONS,
  store: 'store', add: 'store',
  return: 'return',
  router: 'router',
  list: 'list',
}

/** The verb in the Portuguese messages ("Nada para guardar."). */
const VERB: Record<'store' | 'return', string> = { store: 'guardar', return: 'devolver' }

export async function biblioteca(ctl: Controlador, rest: string[], flags: Flags): Promise<number> {
  const [primeira, ...alvos] = rest
  const acao = primeira ? lookUp(LIBRARY_ACTIONS, primeira) : 'list'
  if (!acao) throw new UsageError(`Ação desconhecida: ${primeira}. Use store, return, router ou list.`)
  // Only the router reads --project: in the other actions the flag would be thrown away without warning.
  if (flags.project && acao !== 'router') throw new UsageError(`A opção --project só serve para ${CLI} library router.`)
  const pedida = lerIa(flagText(flags, 'ai'))
  const ias = pedida && pedida !== 'all' ? [pedida] : ctl.presentes()
  if (acao === 'list') return listar(ctl, ias)
  if (acao === 'router') {
    for (const ia of ias) {
      const criados = ctl.garantirRoteador(ia, { projeto: !!flags.project })
      say(criados.length ? `  ${NOME_IA[ia]}: ${criados.map(tilde).join(', ')}` : c.dim(`  ${NOME_IA[ia]}: o roteador já estava lá.`))
    }
    return 0
  }
  if (!alvos.length && !flags.all) throw new UsageError(`Diga o que ${VERB[acao]}: ${CLI} library ${acao} <id ou nome>, ou --all.`)
  const opcoes = { ia: pedida, todos: !!flags.all, simular: !!flags.dryRun }
  const resultados = acao === 'store' ? ctl.guardar(alvos, opcoes) : ctl.devolver(alvos, opcoes)
  if (!resultados.length) say(c.dim(`  Nada para ${VERB[acao]}.`))
  resultados.forEach(mostrarMudanca)
  say()
  return resultados.some((r) => r.erros.length) ? 1 : 0
}

export const cmdLibrary = (rest: string[], flags: Flags) => biblioteca(abrirControlador(), rest, flags)
