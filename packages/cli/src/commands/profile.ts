// specialist-agent profile: enables only what the job uses (video, web, dados, jogos...) and stashes the rest in the library.
// profile --restore goes back to the state before the first profile. The profiles are specialist-context's.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AIS, AI_NAME, HOME_FOLDER, PROFILES_FILE, type Ai, type ChangeResult } from 'specialist-context'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { getCatalog, loadCliCatalog } from '../context.ts'
import { cliCatalogOrNull, openController, readAi } from '../context-controller.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { CLI, ask as askTerminal, c, fail, isInteractive, isYes, say, tilde } from '../ui.ts'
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

export interface ProfileOptions {
  catalog?: Catalog | null
  deps?: ImportDeps
  policy?: () => ContextPolicy
  /** Whether there is someone to answer (the terminal's own answer by default), and how to ask them (tests). */
  interactive?: () => boolean
  ask?: (question: string) => Promise<string>
}

/**
 * The question before a profile is applied or undone (context-budget.md R9), after what would change is on the screen.
 * There is no --yes: the answer is always the person's. Null goes on; a number is the exit code.
 */
async function confirmChange(question: string, o: ProfileOptions): Promise<number | null> {
  say()
  if (!(o.interactive ?? isInteractive)()) {
    fail(tx('  Nada mudou: isto precisa da sua resposta. Rode num terminal, ou use --dry-run para só ver.', '  Nothing changed: this needs your answer. Run it in a terminal, or use --dry-run only to see it.'))
    return 1
  }
  if (isYes(await (o.ask ?? askTerminal)(question))) return null
  say(tx('  Cancelado. Nada mudou.', '  Canceled. Nothing changed.'))
  return 0
}

export async function profile(ctl: ContextController, rest: string[], flags: Flags, share: ProfileOptions = {}): Promise<number> {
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
    if (stops((ai) => ctl.restore(ai, { simulate: true }))) return 1
    let failed = false
    const ais = askedAis(ctl, flags)
    const previews = ais.flatMap((ai) => ctl.restore(ai, { simulate: true }) ?? [])
    previews.forEach(showChange)
    if (previews.length && !flags.dryRun) {
      const stop = await confirmChange(tx('  Voltar ao que era antes dos perfis? [s/N] ', '  Go back to how it was before the profiles? [y/N] '), share)
      if (stop !== null) return stop
      for (const r of ais.flatMap((ai) => ctl.restore(ai) ?? [])) {
        showChange(r)
        failed ||= r.errors.length > 0
      }
    }
    if (!previews.length) say(c.dim(tx(`  Nenhum perfil ativo. Para devolver tudo da biblioteca: ${CLI} library return --all`, `  No active profile. To return everything from the library: ${CLI} library return --all`)))
    else if (!flags.dryRun && !failed) say(c.green(tx('\n  ✓ Voltou ao que era antes dos perfis.', '\n  ✓ Back to how it was before the profiles.')))
    say()
    return failed ? 1 : 0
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
  if (stops((ai) => ctl.applyProfile(name, ai, { simulate: true }))) return 1
  const ais = askedAis(ctl, flags)
  for (const ai of ais) showChange(ctl.applyProfile(name, ai, { simulate: true }))
  let failed = false
  if (!flags.dryRun) {
    const stop = await confirmChange(tx(`  Aplicar o perfil ${name}? [s/N] `, `  Apply the ${name} profile? [y/N] `), share)
    if (stop !== null) return stop
    for (const ai of ais) {
      const r = ctl.applyProfile(name, ai)
      showChange(r)
      failed ||= r.errors.length > 0
    }
  }
  if (!flags.dryRun) say(c.dim(tx(`\n  Para voltar: ${CLI} profile --restore`, `\n  To go back: ${CLI} profile --restore`)))
  say()
  return failed ? 1 : 0
}

/** `profile import --update` downloads the catalog first, and the controller and the preview use that one. */
export async function cmdProfile(rest: string[], flags: Flags): Promise<number> {
  const action = rest[0] ? lookUp(PROFILE_ACTIONS, rest[0]) : undefined
  checkProfileFlags(action, flags)
  if (action !== 'export' && action !== 'import') return profile(openController(), rest, flags)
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
