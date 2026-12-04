// specialist-agent profile: enables only what the job uses (video, web, dados, jogos...) and stashes the rest in the library.
// profile --restore goes back to the state before the first profile. The profiles are specialist-context's.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { AI_NAME, HOME_FOLDER, PROFILES_FILE, type Ai } from 'specialist-context'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { openController, readAi } from '../context-controller.ts'
import { LEGACY_PROFILE_ACTIONS } from '../legacy-names.ts'
import { CLI, c, say, tilde } from '../ui.ts'
import { showChange } from './library.ts'

export type ProfileAction = 'pin' | 'unpin'

/** The English subcommands and the hidden Portuguese ones; any other word is a profile name. */
export const PROFILE_ACTIONS: Readonly<Record<string, ProfileAction>> = { ...LEGACY_PROFILE_ACTIONS, pin: 'pin', unpin: 'unpin' }

function list(ctl: ContextController): number {
  const states = ctl.library.read().profiles
  const active = Object.entries(states).map(([ai, e]) => `${AI_NAME[ai as Ai]}: ${c.cyan(e!.active)}`)
  say()
  say(`  ${c.bold('Perfis')}${active.length ? '   ativo ' + active.join(', ') : c.dim('   nenhum ativo')}`)
  for (const p of ctl.profiles()) say(`    ${p.id.padEnd(10)} ${p.name.padEnd(20)} ${c.dim(p.description)}`)
  const pinned = ctl.profilesConfig().pinned
  say()
  say(c.dim(`  Sempre ligados (fixos): ${pinned.length ? pinned.join(', ') : 'nenhum'}. Plugins com hooks também ficam.`))
  say(c.dim(`  Ligar:     ${CLI} profile video [--ai claude|cursor|codex|all] [--dry-run]`))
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

export async function profile(ctl: ContextController, rest: string[], flags: Flags): Promise<number> {
  const [name, ...others] = rest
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
  const action = lookUp(PROFILE_ACTIONS, name)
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

export const cmdProfile = (rest: string[], flags: Flags) => profile(openController(), rest, flags)
