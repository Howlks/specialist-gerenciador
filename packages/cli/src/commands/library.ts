// specialist-agent library: stashes items outside the context (~/.specialist-agent/library) and restores them when you want.
// Nothing is deleted: each item goes with its way back in the manifest. The library is specialist-context's.
import { join } from 'node:path'
import { type ContextController, type Judged, judged } from '@specialist-agent/core/node/context-controller'
import { AI_NAME, PROFILES_FILE, formatTokens, type Ai, type ChangeResult, type ContextItem, type WholeConnector } from 'specialist-context'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { openController, readAi } from '../context-controller.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'
import { say as tx } from '../lang.ts'

const names = (list: readonly ContextItem[], max = 12) => {
  const n = list.map((i) => i.name)
  return n.length > max ? tx(`${n.slice(0, max).join(', ')} e mais ${n.length - max}`, `${n.slice(0, max).join(', ')} and ${n.length - max} more`) : n.join(', ')
}

/** Why a connector the profile names in `tools` keeps every tool. */
export function wholeReason({ reason }: Pick<WholeConnector, 'reason'>, ai: Ai): string {
  switch (reason) {
    case 'pinned': return tx('fixo', 'pinned')
    case 'not-manageable': return tx('não dá para mudar por aqui', 'cannot be changed from here')
    case 'not-measured': return tx(`ainda não medido: rode ${CLI} context --measure`, `not measured yet: run ${CLI} context --measure`)
    case 'off': return tx('está desligado', 'it is off')
    case 'no-known-tools': return tx('nenhuma ferramenta da lista existe', 'no tool of the list exists')
    case 'no-filter-in-ai': return tx(`o ${AI_NAME[ai]} não filtra ferramenta`, `${AI_NAME[ai]} does not filter tools`)
    case 'multiline-value': return tx('enabled_tools está em várias linhas no config.toml', 'enabled_tools takes several lines in config.toml')
    case 'ambiguous-name': return tx(`o nome se confunde com o de outro conector nas regras do ${AI_NAME[ai]}`, `its name may be read as another connector in the rules of ${AI_NAME[ai]}`)
    case 'no-filter-in-file': return tx(`está num arquivo do ${AI_NAME[ai]} que não filtra ferramenta`, `it is in a file of ${AI_NAME[ai]} that does not filter tools`)
    case 'own-permissions': return tx(`o arquivo do ${AI_NAME[ai]} já tem permissões suas para as ferramentas dele`, `the file of ${AI_NAME[ai]} already has permissions of yours for its tools`)
  }
}

/** The tools of each connector: what leaves, what stays whole and why (per-tool-profile.md R16). */
function showToolFilters(r: ChangeResult): void {
  const f = r.toolFilters
  if (!f) return
  for (const x of f.filtered) {
    say(wrap(`${c.cyan(tx('Ferramentas', 'Tools'))} ${x.connector}: ${tx(`ficam ${x.enabled.length} de ${x.total}`, `${x.enabled.length} of ${x.total} stay`)} (${x.enabled.join(', ')})`, 4))
    if (x.disabled.length) say(wrap(c.dim(`${tx('Desliga', 'Turns off')}: ${x.disabled.map((d) => `${d.name} (~${formatTokens(d.tokens)})`).join(', ')}`), 6))
  }
  for (const n of f.released) say(`    ${c.green(tx('Ferramentas', 'Tools'))} ${n}: ${tx('voltam todas as que o perfil tinha desligado', 'every tool the profile had turned off comes back')}`)
  for (const x of f.unknown) say(c.yellow(wrap(tx(`${x.connector} não tem: ${x.tools.join(', ')}`, `${x.connector} does not have: ${x.tools.join(', ')}`), 4)))
  for (const x of f.whole) say(c.dim(wrap(`${tx(`${x.connector} fica inteiro`, `${x.connector} stays whole`)} (${x.estimated ? '~' : ''}${formatTokens(x.tokens)} tokens): ${wholeReason(x, r.ai)}`, 4)))
}

/** A router line of a change: what was created, `- <path>` what left and `= <path>` what the person changed, which stays. */
export function routerLine(x: string): string {
  if (x.startsWith('- ')) return tx('tirei ', 'removed ') + tilde(x.slice(2))
  if (x.startsWith('= ')) return tx(`${tilde(x.slice(2))} foi mudado por você e ficou no lugar`, `${tilde(x.slice(2))} was changed by you and stayed in place`)
  return tilde(x)
}

/** Shows what changed (or would change, with --dry-run). */
export function showChange(r: ChangeResult): void {
  const title = r.profile ? tx(`Perfil ${c.bold(r.profile)} no ${AI_NAME[r.ai]}`, `Profile ${c.bold(r.profile)} in ${AI_NAME[r.ai]}`) : AI_NAME[r.ai]
  say()
  say(`  ${title}${r.simulated ? c.dim(tx('  (simulação: nada mudou)', '  (simulation: nothing changed)')) : ''}`)
  if (r.enable.length) say(wrap(`${c.green(tx('Liga', 'Turns on'))} (${r.enable.length}): ${names(r.enable)}`, 4))
  if (r.store.length) say(wrap(`${c.cyan(tx('Guarda', 'Stores'))} (${r.store.length}): ${names(r.store)}`, 4))
  if (r.pinned.length) say(wrap(c.dim(tx(`Ficam (fixos ou com hooks): ${names(r.pinned)}`, `Stay (pinned or with hooks): ${names(r.pinned)}`)), 4))
  showToolFilters(r)
  const tools = !!r.toolFilters && (r.toolFilters.filtered.length > 0 || r.toolFilters.released.length > 0)
  if (!r.enable.length && !r.store.length && !tools) say(c.dim(tx('    Nada a mudar.', '    Nothing to change.')))
  for (const e of r.errors) say(c.yellow(`    ! ${e.id}: ${e.error}`))
  for (const x of r.router) say(c.dim(`    ${tx('roteador', 'router')}: ${routerLine(x)}`))
  if (r.savings) say(tx(`    ${r.savings > 0 ? c.green(`~${formatTokens(r.savings)} tokens a menos`) : `~${formatTokens(-r.savings)} tokens a mais`} por conversa.`, `    ${r.savings > 0 ? c.green(`~${formatTokens(r.savings)} fewer tokens`) : `~${formatTokens(-r.savings)} more tokens`} per conversation.`))
  if (r.restartNeeded && !r.simulated && (r.enable.length || r.store.length || tools)) say(c.dim(tx(`    Conectores MCP, plugins e agentes mudam numa sessão nova do ${AI_NAME[r.ai]}.`, `    MCP connectors, plugins and agents change in a new ${AI_NAME[r.ai]} session.`)))
}

function list(ctl: ContextController, ais: readonly Ai[]): number {
  let total = 0
  say()
  say(`  ${c.bold(tx('Biblioteca', 'Library'))} ${c.dim(tilde(ctl.library.folder))}`)
  for (const ai of ais) {
    const stored = ctl.items(ai).filter((i) => i.inLibrary)
    total += stored.length
    if (!stored.length) continue
    say()
    say(`  ${AI_NAME[ai]}`)
    for (const i of stored) say(`    ${i.id.padEnd(48)} ${c.dim('~' + formatTokens(i.cost ?? 0) + ' tokens')}`)
  }
  if (!total) say(c.dim(tx('    Vazia. Tudo o que está instalado carrega em toda conversa.', '    Empty. Everything installed loads in every conversation.')))
  say()
  say(c.dim(tx(`  Guardar:  ${CLI} library store <id ou nome> [--ai claude]   (ids em: ${CLI} context)`, `  Store:  ${CLI} library store <id or name> [--ai claude]   (ids in: ${CLI} context)`)))
  say(c.dim(tx(`  Devolver: ${CLI} library return <id ou nome>   ou   --all`, `  Return: ${CLI} library return <id or name>   or   --all`)))
  say()
  return 0
}

export type LibraryAction = 'store' | 'return' | 'router' | 'list'

/** The actions (`add` is an alias of `store`). */
export const LIBRARY_ACTIONS: Readonly<Record<string, LibraryAction>> = {
  store: 'store', add: 'store',
  return: 'return',
  router: 'router',
  list: 'list',
}

/** The verb in the messages ("Nada para guardar.", "Nothing to store."). */
const VERB: Record<'store' | 'return', string> = { get store() { return tx('guardar', 'store') }, get return() { return tx('devolver', 'return') } }

export async function library(ctl: ContextController, rest: string[], flags: Flags, readPolicy: () => ContextPolicy = contextPolicy): Promise<number> {
  const [first, ...targets] = rest
  const action = first ? lookUp(LIBRARY_ACTIONS, first) : 'list'
  if (!action) throw new UsageError(tx(`Ação desconhecida: ${first}. Use store, return, router ou list.`, `Unknown action: ${first}. Use store, return, router or list.`))
  // Only the router reads --project: in the other actions the flag would be thrown away without warning.
  if (flags.project && action !== 'router') throw new UsageError(tx(`A opção --project só serve para ${CLI} library router.`, `The --project option only works with ${CLI} library router.`))
  const asked = readAi(flagText(flags, 'ai'))
  const ais = asked && asked !== 'all' ? [asked] : ctl.present()
  if (action === 'list') return list(ctl, ais)
  if (action === 'router') {
    if (ctl.profilesConfig().router === false) {
      const file = tilde(join(ctl.root, PROFILES_FILE))
      say(c.dim(tx(`  O roteador está desligado: ${file} tem "router": false. Não criei nada. O que foi criado antes sai na próxima mudança da biblioteca ou do perfil.`, `  The router is off: ${file} has "router": false. Nothing was created. What was created before leaves at the next change of the library or the profile.`)))
      return 0
    }
    for (const ai of ais) {
      const created = ctl.ensureRouter(ai, { project: !!flags.project, simulate: !!flags.dryRun })
      say(created.length ? `  ${AI_NAME[ai]}: ${created.map(tilde).join(', ')}${flags.dryRun ? c.dim(tx('  (simulação: nada mudou)', '  (dry run: nothing changed)')) : ''}` : c.dim(tx(`  ${AI_NAME[ai]}: o roteador já estava lá.`, `  ${AI_NAME[ai]}: the router was already there.`)))
    }
    return 0
  }
  if (!targets.length && !flags.all) throw new UsageError(tx(`Diga o que ${VERB[action]}: ${CLI} library ${action} <id ou nome>, ou --all.`, `Say what to ${VERB[action]}: ${CLI} library ${action} <id or name>, or --all.`))
  const change = (how: Judged) => {
    const options = { ai: asked, all: !!flags.all }
    return action === 'store' ? ctl.store(targets, { ...options, simulate: !!how.simulate }) : ctl.unstore(targets, { ...options, ...how })
  }
  const policy = readPolicy()
  const preview = change({ simulate: true })
  if (stopContextChange({ enable: preview.flatMap((r) => r.enable), leave: preview.flatMap((r) => r.store) }, policy)) return 1
  const results = flags.dryRun ? preview : change(judged(preview))
  if (!results.length) say(c.dim(tx(`  Nada para ${VERB[action]}.`, `  Nothing to ${VERB[action]}.`)))
  results.forEach(showChange)
  say()
  return results.some((r) => r.errors.length) ? 1 : 0
}

export const cmdLibrary = (rest: string[], flags: Flags) => library(openController(), rest, flags)
