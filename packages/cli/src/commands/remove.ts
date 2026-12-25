// specialist-agent remove <targets> [--ai cursor|codex] [--yes] [--dry-run]: removes Cursor and Codex skills and MCP
// servers. A server's configuration is copied to ~/.specialist-agent/removed first; a skill folder goes to
// ~/.specialist-agent/trash. Claude Code items are removed from the window. The rules are in the core
// (`@specialist-agent/core/node/remove-from-ai`).
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { planRemoval, runRemoval } from '@specialist-agent/core/node/remove-from-ai'
import { AI_NAME } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { openController, readAi } from '../context-controller.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, say, tilde, wrap } from '../ui.ts'
import { langOf, say as tx } from '../lang.ts'

const KIND_TEXT = { skill: 'skill', get mcp() { return tx('conector', 'connector') } }

export async function remove(ctl: ContextController, targets: string[], flags: Flags, readPolicy: () => ContextPolicy = contextPolicy): Promise<number> {
  if (!targets.length) throw new UsageError(tx(`Diga o que remover: ${CLI} remove <id ou nome> [--ai cursor|codex].`, `Say what to remove: ${CLI} remove <id or name> [--ai cursor|codex].`))
  const ai = readAi(flagText(flags, 'ai'))
  const plan = planRemoval(ctl, targets, { ai, lang: langOf() })
  if (plan.problems.length) {
    for (const p of plan.problems) fail(wrap(p.text, 2))
    say(c.dim(tx('  Nada foi removido.', '  Nothing was removed.')))
    return 1
  }
  // A required item stays (core/team-policy.md R15): the message names the policy file that asks for it.
  if (stopContextChange({ leave: plan.removals.map((r) => r.item) }, readPolicy())) return 1
  say()
  say('  ' + c.bold(tx('Vai sair', 'Will be removed')))
  for (const r of plan.removals) {
    const kind = KIND_TEXT[r.item.kind as keyof typeof KIND_TEXT] ?? r.item.kind
    // The copy's file name comes from the library when it writes it: before the question, only its folder is certain.
    const where = r.item.kind === 'mcp' ? tx(`cópia da configuração na pasta ${tilde(r.to)}`, `copy of the configuration in the folder ${tilde(r.to)}`) : tx(`a pasta vai para ${tilde(r.to)}`, `the folder goes to ${tilde(r.to)}`)
    const shared = r.alsoIn.length ? tx(`; sai também do ${r.alsoIn.map((x) => AI_NAME[x]).join(' e do ')}, que lê a mesma pasta`, `; it also leaves ${r.alsoIn.map((x) => AI_NAME[x]).join(' and ')}, which reads the same folder`) : ''
    say(wrap(tx(`${r.item.name} (${kind} do ${AI_NAME[r.ai]}${shared}): ${where}`, `${r.item.name} (${kind} in ${AI_NAME[r.ai]}${shared}): ${where}`), 4))
  }
  if (flags.dryRun) {
    say()
    say(c.bold(tx('  Simulação: nada foi removido.', '  Simulation: nothing was removed.')) + c.dim(tx(' Para remover, rode sem --dry-run.', ' To remove, run without --dry-run.')))
    return 0
  }
  if (!flags.yes) {
    say()
    const answer = await ask(tx('  Remover agora? [s/N] ', '  Remove now? [y/N] '))
    if (nobodyAnswered(answer)) {
      fail('  ' + noTerminalText(tx('Nada foi removido.', 'Nothing was removed.')))
      return 1
    }
    if (!isYes(answer)) {
      say(tx('  Cancelado. Nada foi removido.', '  Canceled. Nothing was removed.'))
      return 0
    }
  }
  const results = runRemoval(ctl, plan)
  say()
  for (const r of results) {
    if (r.ok) say(c.green(wrap(`✓ ${r.removal.item.name}: ${r.removal.item.kind === 'mcp' ? tx('cópia em', 'copy in') : tx('foi para', 'went to')} ${tilde(r.to!)}`, 2)))
    else say(c.red(wrap(`${r.removal.item.name}: ${r.error}`, 2)))
  }
  const touched = new Set(results.filter((r) => r.ok).flatMap((r) => [r.removal.ai, ...r.removal.alsoIn]))
  if (touched.size) say(c.dim(tx(`  Vale numa sessão nova do ${(['cursor', 'codex'] as const).filter((x) => touched.has(x)).map((x) => AI_NAME[x]).join(' e do ')}.`, `  Takes effect in a new ${(['cursor', 'codex'] as const).filter((x) => touched.has(x)).map((x) => AI_NAME[x]).join(' and ')} session.`)))
  return results.every((r) => r.ok) ? 0 : 1
}

export const cmdRemove = (targets: string[], flags: Flags) => remove(openController(), targets, flags)
