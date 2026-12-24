// specialist-agent profile: enables only what the job uses (video, web, dados, jogos...) and stashes the rest in the library.
// profile --restore goes back to the state before the first profile. The profiles are specialist-context's.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AIS, AI_NAME, HOME_FOLDER, PROFILES_FILE, type Ai } from 'specialist-context'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { getCatalog } from '../context.ts'
import { cliCatalogOrNull, openController, readAi } from '../context-controller.ts'
import { say as tr } from '../lang.ts'
import { CLI, c, say, tilde } from '../ui.ts'
import { showChange } from './library.ts'
import { showExplanation } from './profile-explain.ts'
import { exportProfile, importProfile, type ImportDeps } from './profile-share.ts'

export type ProfileAction = 'pin' | 'unpin' | 'export' | 'import'

/** The subcommands; any other word is a profile name. */
export const PROFILE_ACTIONS: Readonly<Record<string, ProfileAction>> = { pin: 'pin', unpin: 'unpin', export: 'export', import: 'import' }

/** `--format` belongs only to `export` and `--update` only to `import`. */
export function checkProfileFlags(action: ProfileAction | undefined, flags: Flags): void {
  if (flags.format !== undefined && action !== 'export') throw new UsageError(`A opção --format só serve para ${CLI} profile export.`)
  if (flags.update && action !== 'import') throw new UsageError(`A opção --update só serve para ${CLI} profile import.`)
  if (flags.restore && (action === 'export' || action === 'import')) throw new UsageError(`--restore não serve para profile ${action}.`)
  if (flags.explain && flags.restore) throw new UsageError(tr('--explain e --restore não vão juntos: --explain só mostra um perfil.', '--explain and --restore do not go together: --explain only shows a profile.'))
  if (flags.explain && action) throw new UsageError(tr(`--explain não serve para profile ${action}. Use: ${CLI} profile <nome> --explain`, `--explain does not work with profile ${action}. Use: ${CLI} profile <name> --explain`))
}

function list(ctl: ContextController): number {
  const states = ctl.library.read().profiles
  const active = Object.entries(states).map(([ai, e]) => `${AI_NAME[ai as Ai]}: ${c.cyan(e!.active)}`)
  say()
  say(`  ${c.bold('Perfis')}${active.length ? '   ativo ' + active.join(', ') : c.dim('   nenhum ativo')}`)
  for (const p of ctl.profiles()) say(`    ${p.id.padEnd(10)} ${p.name.padEnd(20)} ${c.dim(p.description)}`)
  const pinned = ctl.profilesConfig().pinned
  say()
  say(c.dim(`  Sempre ligados (fixos): ${pinned.length ? pinned.join(', ') : 'nenhum'}. Plugins com hooks também ficam.`))
  say(c.dim(`  Ligar:     ${CLI} profile video [--ai ${[...AIS, 'all'].join('|')}] [--dry-run]`))
  say(c.dim(tr(`  Explicar:  ${CLI} profile video --explain   (o que muda, os arquivos e a segurança)`, `  Explain:   ${CLI} profile video --explain   (what changes, the files and the security)`)))
  say(c.dim(`  Voltar:    ${CLI} profile --restore`))
  say(c.dim(`  Fixar:     ${CLI} profile pin <id ou nome>   (soltar: profile unpin)`))
  say(c.dim(`  Mudar ou criar perfis: ${tilde(ctl.environment.home)}/${HOME_FOLDER}/${PROFILES_FILE}`))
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

export async function profile(ctl: ContextController, rest: string[], flags: Flags, share: { catalog?: Catalog | null; deps?: ImportDeps } = {}): Promise<number> {
  const [name, ...others] = rest
  const action = name ? lookUp(PROFILE_ACTIONS, name) : undefined
  checkProfileFlags(action, flags)
  if (action === 'export') return exportProfile(ctl, share.catalog === undefined ? cliCatalogOrNull() : share.catalog, others, flags)
  if (action === 'import') return importProfile(ctl, share.catalog === undefined ? cliCatalogOrNull() : share.catalog, others, flags, share.deps)
  if (flags.explain) {
    // It only reads, with or without --dry-run: the change is the library's simulation.
    if (!name) throw new UsageError(tr(`Diga qual perfil explicar: ${CLI} profile <nome> --explain`, `Say which profile to explain: ${CLI} profile <name> --explain`))
    if (others.length) throw new UsageError(tr(`Um perfil por vez. Sobrou: ${others.join(' ')}`, `One profile at a time. Left over: ${others.join(' ')}`))
    for (const ai of askedAis(ctl, flags)) showExplanation(ctl.explainProfile(name, ai))
    say()
    return 0
  }
  if (flags.restore) {
    if (name) throw new UsageError('--restore não recebe nome de perfil.')
    let nothing = true
    for (const ai of askedAis(ctl, flags)) {
      const r = ctl.restore(ai, { simulate: !!flags.dryRun })
      if (!r) continue
      nothing = false
      showChange(r)
    }
    if (nothing) say(c.dim(`  Nenhum perfil ativo. Para devolver tudo da biblioteca: ${CLI} library return --all`))
    else if (!flags.dryRun) say(c.green('\n  ✓ Voltou ao que era antes dos perfis.'))
    say()
    return 0
  }
  if (!name) return list(ctl)
  if (action) {
    if (!others.length) throw new UsageError(`Diga o que ${action === 'pin' ? 'fixar' : 'soltar'}: ${CLI} profile ${action} <id ou nome>`)
    const pinned = action === 'pin' ? ctl.pin(others) : ctl.unpin(others)
    say(`  Fixos: ${pinned.length ? pinned.join(', ') : 'nenhum'}`)
    return 0
  }
  if (others.length) throw new UsageError(`Um perfil por vez. Sobrou: ${others.join(' ')}`)
  let failed = false
  for (const ai of askedAis(ctl, flags)) {
    const r = ctl.applyProfile(name, ai, { simulate: !!flags.dryRun })
    showChange(r)
    failed ||= r.errors.length > 0
  }
  if (!flags.dryRun) say(c.dim(`\n  Para voltar: ${CLI} profile --restore`))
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
    catalog = action === 'import' && flags.update ? (await getCatalog(flags)).catalog : cliCatalogOrNull()
  } catch {
    catalog = null
  }
  return profile(openController(catalog), rest, flags, { catalog })
}
