// specialist-agent rollback <id or key> [--yes] [--dry-run]: takes an item back to the version kept before its last update, by the
// window's own code (core/cli-rollback.md). Shows the versions, the plan code and the commands, and asks.
import { rollbackSteps, versionPage } from '@specialist-agent/manager/agent/versions'
import { texts } from '@specialist-agent/manager/agent/lang'
import type { BootData, Entry, Job, PreviousInfo } from '@specialist-agent/manager/shared/types'
import { type Flags, UsageError } from '../args.ts'
import { shownConnectors } from '../connector-shown.ts'
import { findEntries, typedId, versionOf } from '../installed.ts'
import { langOf, say as tx } from '../lang.ts'
import { openEngine, printPolicyRefused } from '../manager-engine.ts'
import { cliPolicy, stopContextChange } from '../policy.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, quoteArg, say, wrap } from '../ui.ts'

/** Finds what to roll back: by the key, or by a name or the catalog id (the first of its entries that has a kept version). */
export function findRollback(boot: Pick<BootData, 'state'>, target: string): { entry: Entry; prev: PreviousInfo } | null {
  const prev = boot.state.previous || {}
  const entry = findEntries(boot.state.entries, target).find((e) => prev[e.key])
  return entry ? { entry, prev: prev[entry.key]! } : null
}

export async function cmdRollback(rest: string[], flags: Flags): Promise<number> {
  if (rest.length !== 1) throw new UsageError(tx(`Diga o que voltar: ${CLI} rollback <id do catálogo ou chave>`, `Say what to roll back: ${CLI} rollback <catalog id or key>`))
  const sources = cliPolicy()
  const engine = await openEngine({ changes: !flags.dryRun })
  if (!engine) return 1
  const { c: ctl } = engine
  const found = findRollback({ state: ctl.stateForWindow() }, rest[0]!)
  if (!found) {
    // JSON quotes and escapes what was typed: a control character never reaches the terminal as is.
    say(wrap(tx(`Não há versão anterior guardada para ${JSON.stringify(rest[0])}. Ela é guardada a cada atualização feita pelo gerenciador.`, `There is no earlier version kept for ${JSON.stringify(rest[0])}. One is kept at each update made by the manager.`), 2))
    return 1
  }
  const { entry: e, prev } = found
  if (stopContextChange({ enable: [{ id: e.key, name: e.name, catalogId: e.itemId ?? undefined, ...(e.runs ? { runs: e.runs } : {}) }] }, { sources, byId: ctl.installedIndex.byId })) return 1
  const to = prev.version || prev.commit?.slice(0, 7) || '?'
  say()
  say(tx(`  ${c.bold(e.name)}: ${versionOf(e) ?? '?'} → ${to} (guardada em ${prev.at.slice(0, 10)})`, `  ${c.bold(e.name)}: ${versionOf(e) ?? '?'} → ${to} (kept on ${prev.at.slice(0, 10)})`))
  if (prev.code) say(c.dim(tx(`  Código do plano: ${prev.code}`, `  Plan code: ${prev.code}`)))
  for (const line of shownConnectors(e, ctl.entries)) say(wrap(line, 2))
  if (prev.how === 'page') {
    say(c.yellow(wrap(tx('Este tipo não volta sozinho: baixe a versão pela página dela. Nada mudou.', 'This type does not roll back on its own: download the version from its page. Nothing changed.'), 2)))
    say('  ' + versionPage(prev.repo!, to))
    return 0
  }
  for (const s of rollbackSteps(prev, e, texts(langOf()))) {
    const cmd = s.k === 'exec' ? [s.file!, ...(s.args ?? [])].map(quoteArg).join(' ') : s.cmd
    if (cmd) say(c.dim(`    $ ${cmd}`))
  }
  if (flags.dryRun) {
    say(c.bold(tx('  Simulação: nada mudou.', '  Simulation: nothing changed.')) + c.dim(tx(' Para voltar, rode sem --dry-run.', ' To roll back, run without --dry-run.')))
    return 0
  }
  if (!flags.yes) {
    const answer = await ask(tx('  Voltar agora? [s/N] ', '  Roll back now? [y/N] '))
    if (nobodyAnswered(answer)) {
      fail('  ' + noTerminalText(tx('Nada mudou.', 'Nothing changed.')))
      return 1
    }
    if (!isYes(answer)) {
      say(tx('  Cancelado. Nada mudou.', '  Canceled. Nothing changed.'))
      return 0
    }
  }
  let job: Job | null
  try {
    job = await engine.run((await engine.call('rollback', e.key, 'terminal')) as Job | null)
  } catch (err) {
    return printPolicyRefused(err)
  }
  await engine.done()
  say()
  if (job?.state !== 'done') {
    say(c.red(wrap(tx(`${e.name}: não voltou. O erro está acima, e a versão guardada continua guardada.`, `${e.name}: it was not rolled back. The error is above, and the kept version is still kept.`), 2)))
    return 1
  }
  const now = ctl.entryByKey(e.key)
  say(c.green(wrap(`✓ ${e.name}: ${versionOf(e) ?? '?'} → ${(now && versionOf(now)) ?? to}`, 2)))
  say(c.dim(wrap(tx(`Para atualizar de novo: ${CLI} update ${quoteArg(typedId(e))}`, `To update again: ${CLI} update ${quoteArg(typedId(e))}`), 2)))
  return 0
}
