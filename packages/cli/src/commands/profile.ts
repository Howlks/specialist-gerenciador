// specialist-agent profile: enables only what the job uses (video, web, dados, jogos...) and stashes the rest in the library.
// profile --restore goes back to the state before the first profile. The profiles are specialist-context's. Nothing changes
// before the user confirms, in the open window or here (core/profile-requests.md R3).
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AIS, AI_NAME, HOME_FOLDER, PROFILES_FILE, type Ai, type ChangeResult } from 'specialist-context'
import { currentOS } from '@specialist-agent/core/hardware'
import type { Catalog } from '@specialist-agent/core/types'
import type { ProfileRequest } from '@specialist-agent/manager/shared/types'
import { askProfile } from '../agent/open.ts'
import { agentPaths } from '../agent/paths.ts'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { cacheCost, cacheText } from '../cache-cost.ts'
import { getCatalog, loadCliCatalog } from '../context.ts'
import { cliCatalogOrNull, openController, readAi } from '../context-controller.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { CLI, ask, c, isInteractive, isYes, say, tilde, wrap } from '../ui.ts'
import { showChange } from './library.ts'
import { showExplanation } from './profile-explain.ts'
import { exportProfile, importProfile, type ImportDeps } from './profile-share.ts'
import { say as tx } from '../lang.ts'

export type ProfileAction = 'pin' | 'unpin' | 'export' | 'import'

/** The subcommands; any other word is a profile name. */
export const PROFILE_ACTIONS: Readonly<Record<string, ProfileAction>> = { pin: 'pin', unpin: 'unpin', export: 'export', import: 'import' }

/** `--format` belongs only to `export` and `--update` only to `import`. */
export function checkProfileFlags(action: ProfileAction | undefined, flags: Flags): void {
  if (flags.format !== undefined && action !== 'export') throw new UsageError(tx(`A opção --format só serve para ${CLI} profile export.`, `The --format option only works with ${CLI} profile export.`))
  if (flags.update && action !== 'import') throw new UsageError(tx(`A opção --update só serve para ${CLI} profile import.`, `The --update option only works with ${CLI} profile import.`))
  if (flags.restore && (action === 'export' || action === 'import')) throw new UsageError(tx(`--restore não serve para profile ${action}.`, `--restore does not work with profile ${action}.`))
  if (flags.explain && flags.restore) throw new UsageError(tx('--explain e --restore não vão juntos: --explain só mostra um perfil.', '--explain and --restore do not go together: --explain only shows a profile.'))
  if (flags.explain && action) throw new UsageError(tx(`--explain não serve para profile ${action}. Use: ${CLI} profile <nome> --explain`, `--explain does not work with profile ${action}. Use: ${CLI} profile <name> --explain`))
}

function list(ctl: ContextController): number {
  const states = ctl.library.read().profiles
  const active = Object.entries(states).map(([ai, e]) => `${AI_NAME[ai as Ai]}: ${c.cyan(e!.active)}`)
  say()
  say(`  ${c.bold(tx('Perfis', 'Profiles'))}${active.length ? tx('   ativo ', '   active ') + active.join(', ') : c.dim(tx('   nenhum ativo', '   none active'))}`)
  for (const p of ctl.profiles()) say(`    ${p.id.padEnd(10)} ${p.name.padEnd(20)} ${c.dim(p.description)}`)
  const pinned = ctl.profilesConfig().pinned
  say()
  say(c.dim(tx(`  Sempre ligados (fixos): ${pinned.length ? pinned.join(', ') : 'nenhum'}. Plugins com hooks também ficam.`, `  Always on (pinned): ${pinned.length ? pinned.join(', ') : 'none'}. Plugins with hooks stay too.`)))
  say(c.dim(tx(`  Ligar:     ${CLI} profile video [--ai ${[...AIS, 'all'].join('|')}] [--dry-run]`, `  Turn on:   ${CLI} profile video [--ai ${[...AIS, 'all'].join('|')}] [--dry-run]`)))
  say(c.dim(tx(`  Explicar:  ${CLI} profile video --explain   (o que muda, os arquivos e a segurança)`, `  Explain:   ${CLI} profile video --explain   (what changes, the files and the security)`)))
  say(c.dim(tx(`  Voltar:    ${CLI} profile --restore`, `  Go back:   ${CLI} profile --restore`)))
  say(c.dim(tx(`  Fixar:     ${CLI} profile pin <id ou nome>   (soltar: profile unpin)`, `  Pin:       ${CLI} profile pin <id or name>   (release: profile unpin)`)))
  say(c.dim(tx(`  Mudar ou criar perfis: ${tilde(ctl.environment.home)}/${HOME_FOLDER}/${PROFILES_FILE}`, `  Change or create profiles: ${tilde(ctl.environment.home)}/${HOME_FOLDER}/${PROFILES_FILE}`)))
  say()
  return 0
}

/** --ai not given: Claude Code (the first one supported), or the first AI found on the computer. */
function askedAis(ctl: ContextController, flags: Flags): Ai[] {
  const asked = readAi(flagText(flags, 'ai'))
  if (asked === 'all') return ctl.present()
  if (asked) return [asked]
  const present = ctl.present()
  return [present.includes('claude') ? 'claude' : present[0] || 'claude']
}

/** How the user confirms a change of profile. */
export interface ProfileConfirm {
  /** Asks in the terminal; null without an interactive one, and then nothing changes. */
  confirm: ((question: string) => Promise<boolean>) | null
  /** Hands the request to an open window of the manager; false when there is none. */
  inWindow: (request: ProfileRequest) => Promise<boolean>
}

/** Nobody to ask: nothing changes. */
const NOBODY: ProfileConfirm = { confirm: null, inWindow: async () => false }

const changeIds = (list: readonly ChangeResult[]) => JSON.stringify(list.map((r) => [r.ai, r.enable.map((i) => i.id).sort(), r.store.map((i) => i.id).sort(), r.toolFilters?.filtered ?? []]))

/** Shows the change, asks and applies it. `run` gives null for an AI with nothing to go back to; null: no AI had anything. */
async function change(ctl: ContextController, ais: readonly Ai[], flags: Flags, o: ProfileConfirm, run: (ai: Ai, simulate: boolean) => ChangeResult | null, request: (ai: Ai) => ProfileRequest, stops: () => boolean = () => false): Promise<{ code: number; changed: boolean } | null> {
  const plan = () => ais.flatMap((ai) => run(ai, true) ?? [])
  const shown = plan()
  if (!shown.length) return null
  // The window confirms one AI at a time; for more than one, the question stays here.
  if (!flags.dryRun && shown.length === 1 && (await o.inWindow(request(shown[0]!.ai)))) {
    say()
    say(c.bold(tx('  Confirme na janela do Specialist Agent. Nada mudou ainda.', '  Confirm in the Specialist Agent window. Nothing has changed yet.')))
    say()
    return { code: 0, changed: false }
  }
  for (const r of shown) {
    showChange(r)
    const cost = cacheCost(ctl, r)
    if (cost) say(c.yellow(wrap(cacheText(cost), 4)))
  }
  if (flags.dryRun) return { code: shown.some((r) => r.errors.length) ? 1 : 0, changed: false }
  say()
  if (!o.confirm) {
    say(c.yellow(wrap(tx('Preciso de um terminal interativo para perguntar. Nada mudou.', 'An interactive terminal is needed to ask. Nothing changed.'), 2)))
    say()
    return { code: 1, changed: false }
  }
  if (!(await o.confirm(tx('  Aplicar agora? [s/N] ', '  Apply now? [y/N] ')))) {
    say(c.dim(tx('  Cancelado. Nada mudou.', '  Cancelled. Nothing changed.')))
    say()
    return { code: 0, changed: false }
  }
  // What applies is what was shown: the computer may have changed while the question was open.
  if (changeIds(plan()) !== changeIds(shown)) {
    say(c.yellow(wrap(tx('Os itens instalados mudaram enquanto você decidia. Nada mudou: rode o comando de novo.', 'The installed items changed while you were deciding. Nothing changed: run the command again.'), 2)))
    say()
    return { code: 1, changed: false }
  }
  // The same ids may run something else by now, and the policy may be another one.
  if (stops()) return { code: 1, changed: false }
  let failed = false
  for (const { ai } of shown) {
    const r = run(ai, false)
    if (!r) continue
    showChange(r)
    failed ||= r.errors.length > 0
  }
  return { code: failed ? 1 : 0, changed: true }
}

export async function profile(ctl: ContextController, rest: string[], flags: Flags, share: { catalog?: Catalog | null; deps?: ImportDeps; policy?: () => ContextPolicy; asking?: ProfileConfirm } = {}): Promise<number> {
  const { asking = NOBODY } = share
  const [name, ...others] = rest
  const action = name ? lookUp(PROFILE_ACTIONS, name) : undefined
  checkProfileFlags(action, flags)
  if (action === 'export') return exportProfile(ctl, share.catalog === undefined ? cliCatalogOrNull() : share.catalog, others, flags)
  if (action === 'import') return importProfile(ctl, share.catalog === undefined ? cliCatalogOrNull() : share.catalog, others, flags, share.deps)
  if (flags.explain) {
    // It only reads, with or without --dry-run: the change is the library's simulation.
    if (!name) throw new UsageError(tx(`Diga qual perfil explicar: ${CLI} profile <nome> --explain`, `Say which profile to explain: ${CLI} profile <name> --explain`))
    if (others.length) throw new UsageError(tx(`Um perfil por vez. Sobrou: ${others.join(' ')}`, `One profile at a time. Left over: ${others.join(' ')}`))
    for (const ai of askedAis(ctl, flags)) showExplanation(ctl.explainProfile(name, ai))
    say()
    return 0
  }
  const stops = (preview: (ai: Ai) => Pick<ChangeResult, 'enable' | 'store'> | null) => {
    const policy = (share.policy ?? contextPolicy)()
    if (!policy.sources.length) return false
    const changes = askedAis(ctl, flags).flatMap((ai) => preview(ai) ?? [])
    return stopContextChange({ enable: changes.flatMap((r) => r.enable), leave: changes.flatMap((r) => r.store) }, policy, { pinHint: !flags.restore })
  }
  if (flags.restore) {
    if (name) throw new UsageError(tx('--restore não recebe nome de perfil.', '--restore does not take a profile name.'))
    // Every AI is checked before the first one changes.
    const refused = () => stops((ai) => ctl.restore(ai, { simulate: true }))
    if (refused()) return 1
    const done = await change(ctl, askedAis(ctl, flags), flags, asking, (ai, simulate) => ctl.restore(ai, { simulate }), (ai) => ({ restore: { ai } }), refused)
    if (!done) say(c.dim(tx(`  Nenhum perfil ativo. Para devolver tudo da biblioteca: ${CLI} library return --all`, `  No active profile. To return everything from the library: ${CLI} library return --all`)))
    else if (done.changed && !done.code) say(c.green(tx('\n  ✓ O que os perfis guardaram voltou ao lugar.', '\n  ✓ What the profiles stored is back in place.')))
    say()
    return done?.code ?? 0
  }
  if (!name) return list(ctl)
  if (action) {
    if (!others.length) throw new UsageError(tx(`Diga o que ${action === 'pin' ? 'fixar' : 'soltar'}: ${CLI} profile ${action} <id ou nome>`, `Say what to ${action}: ${CLI} profile ${action} <id or name>`))
    const pinned = action === 'pin' ? ctl.pin(others) : ctl.unpin(others)
    say(tx(`  Fixos: ${pinned.length ? pinned.join(', ') : 'nenhum'}`, `  Pinned: ${pinned.length ? pinned.join(', ') : 'none'}`))
    if (action === 'pin') for (const x of ctl.unmatchedPins(others)) say(c.yellow(`  ! ${tx(`"${x}" não combina com nenhum item instalado. Confira o nome em`, `"${x}" matches no installed item. Check the name in`)}: ${CLI} context`))
    return 0
  }
  if (others.length) throw new UsageError(tx(`Um perfil por vez. Sobrou: ${others.join(' ')}`, `One profile at a time. Left over: ${others.join(' ')}`))
  const refused = () => stops((ai) => ctl.applyProfile(name, ai, { simulate: true }))
  if (refused()) return 1
  const done = await change(ctl, askedAis(ctl, flags), flags, asking, (ai, simulate) => ctl.applyProfile(name, ai, { simulate }), (ai) => ({ profile: { id: name, ai } }), refused)
  if (done?.changed) say(c.dim(tx(`\n  Para voltar: ${CLI} profile --restore`, `\n  To go back: ${CLI} profile --restore`)))
  say()
  return done?.code ?? 0
}

/** `profile import --update` downloads the catalog first, and the controller and the preview use that one. */
export async function cmdProfile(rest: string[], flags: Flags): Promise<number> {
  const action = rest[0] ? lookUp(PROFILE_ACTIONS, rest[0]) : undefined
  checkProfileFlags(action, flags)
  if (action !== 'export' && action !== 'import') {
    const asking: ProfileConfirm = { confirm: isInteractive() ? async (q) => isYes(await ask(q)) : null, inWindow: (request) => askProfile(agentPaths(currentOS(process.platform)), request) }
    return profile(openController(), rest, flags, { asking })
  }
  let catalog: Catalog | null
  try {
    // An exported code is made to be shared: it only knows the public items (core/private-catalog.md).
    if (action === 'export') catalog = loadCliCatalog().publicCatalog
    else catalog = flags.update ? (await getCatalog(flags)).catalog : cliCatalogOrNull()
  } catch {
    catalog = null
  }
  return profile(openController(catalog), rest, flags, { catalog })
}
