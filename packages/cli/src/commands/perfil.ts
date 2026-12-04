// specialist-agent profile: enables only what the job uses (video, web, dados, jogos...) and stashes the rest in the library.
// profile --restore goes back to the state before the first profile.
import { NOME_IA, type IA } from '@specialist-agent/core/controlador/tipos'
import type { Controlador } from '@specialist-agent/core/node/controlador/controlador'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { abrirControlador, lerIa } from '../controlador.ts'
import { LEGACY_PROFILE_ACTIONS } from '../legacy-names.ts'
import { CLI, c, say, tilde } from '../ui.ts'
import { mostrarMudanca } from './biblioteca.ts'

export type ProfileAction = 'pin' | 'unpin'

/** The English subcommands and the hidden Portuguese ones; any other word is a profile name. */
export const PROFILE_ACTIONS: Readonly<Record<string, ProfileAction>> = { ...LEGACY_PROFILE_ACTIONS, pin: 'pin', unpin: 'unpin' }

function listar(ctl: Controlador): number {
  const estado = ctl.biblioteca.ler().perfis
  const ativos = Object.entries(estado).map(([ia, e]) => `${NOME_IA[ia as IA]}: ${c.cyan(e!.ativo)}`)
  say()
  say(`  ${c.bold('Perfis')}${ativos.length ? '   ativo ' + ativos.join(', ') : c.dim('   nenhum ativo')}`)
  for (const p of ctl.perfis()) say(`    ${p.id.padEnd(10)} ${p.nome.padEnd(20)} ${c.dim(p.descricao)}`)
  const fixos = ctl.configPerfis().fixos
  say()
  say(c.dim(`  Sempre ligados (fixos): ${fixos.length ? fixos.join(', ') : 'nenhum'}. Plugins com hooks também ficam.`))
  say(c.dim(`  Ligar:     ${CLI} profile video [--ai claude|cursor|codex|all] [--dry-run]`))
  say(c.dim(`  Voltar:    ${CLI} profile --restore`))
  say(c.dim(`  Fixar:     ${CLI} profile pin <id ou nome>   (soltar: profile unpin)`))
  say(c.dim(`  Mudar ou criar perfis: ${tilde(ctl.amb.home)}/.specialist-agent/perfis.json`))
  say()
  return 0
}

/** --ai not given: Claude Code (the first one supported), or the first AI found on the computer. */
function iasPedidas(ctl: Controlador, flags: Flags): IA[] {
  const pedida = lerIa(flagText(flags, 'ai'))
  if (pedida === 'all') return ctl.presentes()
  if (pedida) return [pedida]
  const presentes = ctl.presentes()
  return [presentes.includes('claude') ? 'claude' : presentes[0] || 'claude']
}

export async function perfil(ctl: Controlador, rest: string[], flags: Flags): Promise<number> {
  const [nome, ...outros] = rest
  if (flags.restore) {
    if (nome) throw new UsageError('--restore não recebe nome de perfil.')
    let nada = true
    for (const ia of iasPedidas(ctl, flags)) {
      const r = ctl.restaurar(ia, { simular: !!flags.dryRun })
      if (!r) continue
      nada = false
      mostrarMudanca(r)
    }
    if (nada) say(c.dim(`  Nenhum perfil ativo. Para devolver tudo da biblioteca: ${CLI} library return --all`))
    else if (!flags.dryRun) say(c.green('\n  ✓ Voltou ao que era antes dos perfis.'))
    say()
    return 0
  }
  if (!nome) return listar(ctl)
  const acao = lookUp(PROFILE_ACTIONS, nome)
  if (acao) {
    if (!outros.length) throw new UsageError(`Diga o que ${acao === 'pin' ? 'fixar' : 'soltar'}: ${CLI} profile ${acao} <id ou nome>`)
    const fixos = acao === 'pin' ? ctl.fixar(outros) : ctl.soltar(outros)
    say(`  Fixos: ${fixos.length ? fixos.join(', ') : 'nenhum'}`)
    return 0
  }
  if (outros.length) throw new UsageError(`Um perfil por vez. Sobrou: ${outros.join(' ')}`)
  let erro = false
  for (const ia of iasPedidas(ctl, flags)) {
    const r = ctl.aplicarPerfil(nome, ia, { simular: !!flags.dryRun })
    mostrarMudanca(r)
    erro ||= r.erros.length > 0
  }
  if (!flags.dryRun) say(c.dim(`\n  Para voltar: ${CLI} profile --restore`))
  say()
  return erro ? 1 : 0
}

export const cmdProfile = (rest: string[], flags: Flags) => perfil(abrirControlador(), rest, flags)
