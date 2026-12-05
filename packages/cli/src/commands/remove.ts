// specialist-agent remove <targets> [--ai cursor|codex] [--yes] [--dry-run]: removes Cursor and Codex skills and MCP
// servers. A server's configuration is copied to ~/.specialist-agent/removidos first; a skill folder goes to
// ~/.specialist-agent/lixeira. Claude Code items are removed from the window. The rules are in the core
// (`@specialist-agent/core/node/remove-from-ai`).
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { planRemoval, runRemoval } from '@specialist-agent/core/node/remove-from-ai'
import { AI_NAME } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { openController, readAi } from '../context-controller.ts'
import { CLI, ask, c, fail, isYes, say, tilde, wrap } from '../ui.ts'

const KIND_TEXT = { skill: 'skill', mcp: 'conector' } as const

export async function remove(ctl: ContextController, targets: string[], flags: Flags): Promise<number> {
  if (!targets.length) throw new UsageError(`Diga o que remover: ${CLI} remove <id ou nome> [--ai cursor|codex].`)
  const ai = readAi(flagText(flags, 'ai'))
  const plan = planRemoval(ctl, targets, { ai })
  if (plan.problems.length) {
    for (const p of plan.problems) fail(wrap(p.text, 2))
    say(c.dim('  Nada foi removido.'))
    return 1
  }
  say()
  say('  ' + c.bold('Vai sair'))
  for (const r of plan.removals) {
    const kind = KIND_TEXT[r.item.kind as keyof typeof KIND_TEXT] ?? r.item.kind
    // The copy's file name comes from the library when it writes it: before the question, only its folder is certain.
    const where = r.item.kind === 'mcp' ? `cópia da configuração na pasta ${tilde(r.to)}` : `a pasta vai para ${tilde(r.to)}`
    const shared = r.alsoIn.length ? `; sai também do ${r.alsoIn.map((x) => AI_NAME[x]).join(' e do ')}, que lê a mesma pasta` : ''
    say(wrap(`${r.item.name} (${kind} do ${AI_NAME[r.ai]}${shared}): ${where}`, 4))
  }
  if (flags.dryRun) {
    say()
    say(c.bold('  Simulação: nada foi removido.') + c.dim(' Para remover, rode sem --dry-run.'))
    return 0
  }
  if (!flags.yes) {
    say()
    if (!isYes(await ask('  Remover agora? [s/N] '))) {
      say('  Cancelado. Nada foi removido.')
      return 0
    }
  }
  const results = runRemoval(ctl, plan)
  say()
  for (const r of results) {
    if (r.ok) say(c.green(wrap(`✓ ${r.removal.item.name}: ${r.removal.item.kind === 'mcp' ? 'cópia em' : 'foi para'} ${tilde(r.to!)}`, 2)))
    else say(c.red(wrap(`${r.removal.item.name}: ${r.error}`, 2)))
  }
  const touched = new Set(results.filter((r) => r.ok).flatMap((r) => [r.removal.ai, ...r.removal.alsoIn]))
  if (touched.size) say(c.dim(`  Vale numa sessão nova do ${(['cursor', 'codex'] as const).filter((x) => touched.has(x)).map((x) => AI_NAME[x]).join(' e do ')}.`))
  return results.every((r) => r.ok) ? 0 : 1
}

export const cmdRemove = (targets: string[], flags: Flags) => remove(openController(), targets, flags)
