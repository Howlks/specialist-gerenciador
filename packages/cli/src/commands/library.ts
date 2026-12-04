// specialist-agent library: stashes items outside the context (~/.specialist-agent/biblioteca) and restores them when you want.
// Nothing is deleted: each item goes with its way back in the manifest. The library is specialist-context's.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AI_NAME, formatTokens, type Ai, type ChangeResult, type ContextItem } from 'specialist-context'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { openController, readAi } from '../context-controller.ts'
import { LEGACY_LIBRARY_ACTIONS } from '../legacy-names.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'

const names = (list: readonly ContextItem[], max = 12) => {
  const n = list.map((i) => i.name)
  return n.length > max ? `${n.slice(0, max).join(', ')} e mais ${n.length - max}` : n.join(', ')
}

/** Shows what changed (or would change, with --dry-run). */
export function showChange(r: ChangeResult): void {
  const title = r.profile ? `Perfil ${c.bold(r.profile)} no ${AI_NAME[r.ai]}` : AI_NAME[r.ai]
  say()
  say(`  ${title}${r.simulated ? c.dim('  (simulação: nada mudou)') : ''}`)
  if (r.enable.length) say(wrap(`${c.green('Liga')} (${r.enable.length}): ${names(r.enable)}`, 4))
  if (r.store.length) say(wrap(`${c.cyan('Guarda')} (${r.store.length}): ${names(r.store)}`, 4))
  if (r.pinned.length) say(wrap(c.dim(`Ficam (fixos ou com hooks): ${names(r.pinned)}`), 4))
  if (!r.enable.length && !r.store.length) say(c.dim('    Nada a mudar.'))
  for (const e of r.errors) say(c.yellow(`    ! ${e.id}: ${e.error}`))
  for (const x of r.router) say(c.dim(`    roteador: ${x.startsWith('- ') ? 'tirei ' + tilde(x.slice(2)) : tilde(x)}`))
  if (r.savings) say(`    ${r.savings > 0 ? c.green(`~${formatTokens(r.savings)} tokens a menos`) : `~${formatTokens(-r.savings)} tokens a mais`} por conversa.`)
  if (r.restartNeeded && !r.simulated && (r.enable.length || r.store.length)) say(c.dim(`    Conectores MCP, plugins e agentes mudam numa sessão nova do ${AI_NAME[r.ai]}.`))
}

function list(ctl: ContextController, ais: readonly Ai[]): number {
  let total = 0
  say()
  say(`  ${c.bold('Biblioteca')} ${c.dim(tilde(ctl.library.folder))}`)
  for (const ai of ais) {
    const stored = ctl.items(ai).filter((i) => i.inLibrary)
    total += stored.length
    if (!stored.length) continue
    say()
    say(`  ${AI_NAME[ai]}`)
    for (const i of stored) say(`    ${i.id.padEnd(48)} ${c.dim('~' + formatTokens(i.cost ?? 0) + ' tokens')}`)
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

export async function library(ctl: ContextController, rest: string[], flags: Flags): Promise<number> {
  const [first, ...targets] = rest
  const action = first ? lookUp(LIBRARY_ACTIONS, first) : 'list'
  if (!action) throw new UsageError(`Ação desconhecida: ${first}. Use store, return, router ou list.`)
  // Only the router reads --project: in the other actions the flag would be thrown away without warning.
  if (flags.project && action !== 'router') throw new UsageError(`A opção --project só serve para ${CLI} library router.`)
  const asked = readAi(flagText(flags, 'ai'))
  const ais = asked && asked !== 'all' ? [asked] : ctl.present()
  if (action === 'list') return list(ctl, ais)
  if (action === 'router') {
    for (const ai of ais) {
      const created = ctl.ensureRouter(ai, { project: !!flags.project })
      say(created.length ? `  ${AI_NAME[ai]}: ${created.map(tilde).join(', ')}` : c.dim(`  ${AI_NAME[ai]}: o roteador já estava lá.`))
    }
    return 0
  }
  if (!targets.length && !flags.all) throw new UsageError(`Diga o que ${VERB[action]}: ${CLI} library ${action} <id ou nome>, ou --all.`)
  const options = { ai: asked, all: !!flags.all, simulate: !!flags.dryRun }
  const results = action === 'store' ? ctl.store(targets, options) : ctl.unstore(targets, options)
  if (!results.length) say(c.dim(`  Nada para ${VERB[action]}.`))
  results.forEach(showChange)
  say()
  return results.some((r) => r.errors.length) ? 1 : 0
}

export const cmdLibrary = (rest: string[], flags: Flags) => library(openController(), rest, flags)
