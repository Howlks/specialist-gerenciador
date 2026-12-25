// specialist-agent remove <targets> [--ai <ai>] [--yes] [--dry-run], and remove --undo [<targets>]: takes skills, connectors, plugins,
// mods and agents out of any AI. The other AIs' rules are in the core (`@specialist-agent/core/node/remove-from-ai`); a
// Claude Code item goes through the window's own code (core/cli-update-and-list.md R9 to R12), which keeps registry.json right.
// A copy stays in ~/.specialist-agent (trash or removed), and `--undo` brings it back.
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { knownMarketplaces, lonelyMarketplace } from '@specialist-agent/core/node/marketplaces'
import { REMOVABLE, planRemoval, runRemoval, type Removal } from '@specialist-agent/core/node/remove-from-ai'
import type { Entry, Job } from '@specialist-agent/manager/shared/types'
import { join } from 'node:path'
import { AIS, AI_NAME, isProtected, type Ai, type ContextItem, type Lever } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { aiValues, openController, readAi } from '../context-controller.ts'
import { findEntries, kindOf, typedId } from '../installed.ts'
import { langOf, say as tx } from '../lang.ts'
import { openEngine, printPolicyRefused, type Engine } from '../manager-engine.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { bringBackRemoved, forgetRemoved, pickRemoved, readRemovals, recordRemoval, undoProblem, type Removed } from '../removals.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, quoteArg, say, tilde, wrap } from '../ui.ts'

const nothing = () => tx('Nada foi removido.', 'Nothing was removed.')
/** The names of the AIs, always in the same order. */
const and = (ais: Iterable<Ai>) => {
  const all = new Set(ais)
  return AIS.filter((x) => all.has(x)).map((x) => AI_NAME[x]).join(tx(' e do ', ' and '))
}
const folderName = (i: ContextItem) => i.id.replace(/#\d+$/, '').split(':').pop()

const leverFile = (l: Lever) => ('file' in l ? l.file : l.path)

/** Asks before a change. null: go on; otherwise the exit code, with the reason on the screen. */
async function stopped(flags: Flags, question: string, unchanged: string): Promise<number | null> {
  if (flags.yes) return null
  say()
  const answer = await ask(question)
  if (nobodyAnswered(answer)) {
    fail('  ' + noTerminalText(unchanged))
    return 1
  }
  if (isYes(answer)) return null
  say(tx('  Cancelado. ', '  Canceled. ') + unchanged)
  return 0
}

/** The Claude Code entry of a target, or why it is not removed from here. */
function claudeEntry(engine: Engine, target: string): Entry | { problem: string } {
  const all = findEntries(engine.c.entries.filter((e) => e.ai === 'claude' || !e.ai), target)
  const inClaude = all.filter((e) => e.ai === 'claude')
  const found = inClaude.length ? inClaude : all
  if (!found.length) return { problem: tx(`Não achei ${target} entre o que está instalado. Veja a lista: ${CLI} list`, `Could not find ${target} among what is installed. See the list: ${CLI} list`) }
  if (found.length > 1) return { problem: tx(`${target} é mais de um item: ${found.map(typedId).join(', ')}. Use o id.`, `${target} is more than one item: ${found.map(typedId).join(', ')}. Use the id.`) }
  const e = found[0]!
  if (!e.ai) return { problem: tx(`${e.name} é um programa ou uma pasta: remova pela janela (${CLI} open).`, `${e.name} is a program or a folder: remove it from the window (${CLI} open).`) }
  if ((e.source === 'skill' || e.source === 'mcp') && isProtected(e.source, e.id)) return { problem: tx(`${e.name} é do próprio Specialist Agent e não sai por aqui.`, `${e.name} belongs to Specialist Agent itself and does not leave from here.`) }
  if (e.stored) return { problem: tx(`${typedId(e)} está guardado na biblioteca: devolva antes (${CLI} library return ${typedId(e)}).`, `${typedId(e)} is stored in the library: return it first (${CLI} library return ${typedId(e)}).`) }
  if (!e.can.remove) return { problem: tx(`${typedId(e)} não pode ser removido por aqui.`, `${typedId(e)} cannot be removed from here.`) }
  return e
}

/** Where a Claude Code item goes, for the line before the question. */
function claudeWhere({ ctx }: Engine, e: Entry): string {
  if (e.source === 'plugin') {
    const market = lonelyMarketplace(ctx, e.id)
    return tx('o Claude Code desinstala; o --undo baixa de novo', 'Claude Code uninstalls it; --undo downloads it again') + (market ? tx(`. O marketplace ${market} sai junto: nada mais usa`, `. The marketplace ${market} leaves too: nothing else uses it`) : '')
  }
  if (e.source === 'mcp') return tx(`cópia da configuração na pasta ${tilde(join(ctx.data, 'removed', 'claude', 'mcp'))}`, `copy of the configuration in the folder ${tilde(join(ctx.data, 'removed', 'claude', 'mcp'))}`)
  return tx(`vai para ${tilde(ctx.trashDir)}`, `goes to ${tilde(ctx.trashDir)}`)
}

/** What `--undo` needs, read before the removal. Without the copy (`kept`), there is nothing to bring back. */
function claudeRecord({ ctx, registry }: Engine, e: Entry): (kept: string | undefined) => Removed | null {
  const mark = e.itemId ? registry.get().items[e.itemId]?.via : undefined
  const common = { id: typedId(e), name: e.source === 'mcp' ? e.id : e.name, ai: 'claude' as const, ...(e.itemId ? { catalogId: e.itemId } : {}), ...(mark ? { mark } : {}) }
  if (e.source === 'plugin') {
    const name = e.id.split('@')[1] ?? ''
    const source = knownMarketplaces(ctx)[name]
    return () => ({ ...common, kind: 'plugin', plugin: e.id, scope: e.scope ?? 'user', enabled: e.enabled !== false, ...(source ? { marketplace: { name, source } } : {}) })
  }
  if (e.source === 'mcp') {
    const lever = e.enabled === false ? { mode: 'json' as const, file: ctx.disabledMcp, key: [e.id] } : { mode: 'json' as const, file: ctx.claudeJson, key: ['mcpServers', e.id] }
    return (copy) => (copy ? { ...common, kind: 'connector', lever, copy } : null)
  }
  const agents = e.source === 'folder' && e.kind === 'agent' ? { agents: e.enabled !== false } : {}
  return (to) => (to && e.path ? { ...common, kind: 'files', from: e.path, to, ...agents } : null)
}

const otherRecord = ({ item, ai }: Removal, to: string): Removed | null => {
  const common = { id: item.id, name: item.name, ai, ...(item.catalogId ? { catalogId: item.catalogId } : {}) }
  if (item.kind !== 'mcp') return { ...common, kind: 'files', from: item.path, to }
  return item.lever ? { ...common, kind: 'connector', lever: item.lever, copy: to } : null
}

export async function remove(ctl: ContextController, targets: string[], flags: Flags, readPolicy: () => ContextPolicy = contextPolicy): Promise<number> {
  if (flags.undo) return undo(ctl, targets, flags, readPolicy)
  if (!targets.length) throw new UsageError(tx(`Diga o que remover: ${CLI} remove <id ou nome> [--ai ${aiValues()}].`, `Say what to remove: ${CLI} remove <id or name> [--ai ${aiValues()}].`))
  const ai = readAi(flagText(flags, 'ai'))
  const { home } = ctl.environment
  const present = ctl.present()
  const everyAi = !ai || ai === 'all'
  // Without any other AI on this computer, everything is Claude Code's.
  const plan = planRemoval(ctl, targets, { ai: everyAi && !REMOVABLE.some((x) => present.includes(x)) ? 'claude' : ai, lang: langOf() })
  const problems: string[] = []
  const forClaude: string[] = []
  for (const p of plan.problems) {
    // An id of another AI (`cursor:mcp:x`) and an AI chosen in --ai are never looked for in Claude Code.
    const other = REMOVABLE.some((x) => p.target.trim().toLowerCase().startsWith(`${x}:`))
    if ((ai === 'claude' || everyAi) && p.code && !other) forClaude.push(p.target)
    else problems.push(p.text)
  }
  if (everyAi && present.includes('claude')) {
    const claude = ctl.items('claude')
    for (const r of plan.removals) {
      const t = r.target.trim().toLowerCase()
      const twin = t.startsWith(`${r.ai}:`) ? undefined : claude.find((i) => [i.name, folderName(i), i.catalogId].some((x) => x?.toLowerCase() === t))
      if (twin) problems.push(tx(`${r.target} é mais de um item: ${r.item.id}, ${twin.id}. Use o id ou --ai.`, `${r.target} is more than one item: ${r.item.id}, ${twin.id}. Use the id or --ai.`))
    }
  }
  const engine = forClaude.length && !problems.length ? await openEngine({ changes: !flags.dryRun, home }) : null
  if (forClaude.length && !problems.length && !engine) return 1
  const entries: Entry[] = []
  for (const target of engine ? forClaude : []) {
    const e = claudeEntry(engine!, target)
    if ('problem' in e) problems.push(e.problem)
    else if (!entries.includes(e)) entries.push(e)
  }
  if (problems.length) {
    for (const p of problems) fail(wrap(p, 2))
    say(c.dim('  ' + nothing()))
    return 1
  }
  // A required item stays (core/team-policy.md R15): the message names the policy file that asks for it.
  const leave = [...plan.removals.map((r) => r.item), ...entries.map((e) => ({ id: typedId(e), name: e.name, catalogId: e.itemId ?? undefined }))]
  if (stopContextChange({ leave }, readPolicy())) return 1
  say()
  say('  ' + c.bold(tx('Vai sair', 'Will be removed')))
  for (const r of plan.removals) {
    const kind = kindOf(r.item)
    // The copy's file name comes from the library when it writes it: before the question, only its folder is certain.
    const where = r.item.kind === 'mcp' ? tx(`cópia da configuração na pasta ${tilde(r.to)}`, `copy of the configuration in the folder ${tilde(r.to)}`) : tx(`a pasta vai para ${tilde(r.to)}`, `the folder goes to ${tilde(r.to)}`)
    const shared = r.alsoIn.length ? tx(`; sai também do ${and(r.alsoIn)}, que lê a mesma pasta`, `; it also leaves ${and(r.alsoIn)}, which reads the same folder`) : ''
    say(wrap(tx(`${r.item.name} (${kind} do ${AI_NAME[r.ai]}${shared}): ${where}`, `${r.item.name} (${kind} in ${AI_NAME[r.ai]}${shared}): ${where}`), 4))
  }
  for (const e of entries) say(wrap(tx(`${e.name} (${kindOf(e)} do ${AI_NAME.claude}): ${claudeWhere(engine!, e)}`, `${e.name} (${kindOf(e)} in ${AI_NAME.claude}): ${claudeWhere(engine!, e)}`), 4))
  if (flags.dryRun) {
    say()
    say(c.bold(tx('  Simulação: nada foi removido.', '  Simulation: nothing was removed.')) + c.dim(tx(' Para remover, rode sem --dry-run.', ' To remove, run without --dry-run.')))
    return 0
  }
  const stop = await stopped(flags, tx('  Remover agora? [s/N] ', '  Remove now? [y/N] '), nothing())
  if (stop !== null) return stop

  const kept: Removed[] = []
  const touched = new Set<Ai>()
  let failed = false
  const line = (ok: boolean, text: string) => (ok ? say(c.green(wrap(`✓ ${text}`, 2))) : say(c.red(wrap(text, 2))))
  const results = runRemoval(ctl, plan)
  say()
  for (const r of results) {
    line(r.ok, `${r.removal.item.name}: ${r.ok ? `${r.removal.item.kind === 'mcp' ? tx('cópia em', 'copy in') : tx('foi para', 'went to')} ${tilde(r.to!)}` : r.error}`)
    if (!r.ok) {
      failed = true
      continue
    }
    for (const x of [r.removal.ai, ...r.removal.alsoIn]) touched.add(x)
    const record = otherRecord(r.removal, r.to!)
    if (record) kept.push(record)
  }
  // Kept before Claude Code's turn, which can stop in the middle.
  let refused = 0
  for (const e of entries) {
    const record = claudeRecord(engine!, e)
    let job: Job | null
    try {
      job = await engine!.run((await engine!.call('remove', e.key, 'terminal')) as Job | null)
    } catch (err) {
      refused = printPolicyRefused(err)
      break
    }
    // The job says "done" with a step that needs the person too: the list is what tells whether it left.
    const ok = job?.state === 'done' && !engine!.c.entryByKey(e.key)
    if (!ok) failed = true
    else {
      touched.add('claude')
      const r = record(engine!.kept.get(e.key))
      if (r) kept.push(r)
    }
    const copy = engine!.kept.get(e.key)
    line(ok, `${e.name}: ${!ok ? tx('não saiu. O erro está acima.', 'it was not removed. The error is above.') : !copy ? tx('removido', 'removed') : `${e.source === 'mcp' ? tx('cópia em', 'copy in') : tx('foi para', 'went to')} ${tilde(copy)}`}`)
  }
  recordRemoval(home, kept)
  await engine?.done()
  if (touched.size) say(c.dim(tx(`  Vale numa sessão nova do ${and(touched)}.`, `  Takes effect in a new ${and(touched)} session.`)))
  if (kept.length) say(c.dim(tx(`  Para trazer de volta: ${CLI} remove --undo`, `  To bring it back: ${CLI} remove --undo`)))
  return failed || refused ? 1 : 0
}

/** `remove --undo`: the last removal, or the last one of each name. */
async function undo(ctl: ContextController, targets: string[], flags: Flags, readPolicy: () => ContextPolicy): Promise<number> {
  if (flags.ai) throw new UsageError(tx('Use --undo sem --ai: cada item volta para a IA de onde saiu.', 'Use --undo without --ai: each item goes back to the AI it left.'))
  const { home } = ctl.environment
  const unchanged = tx('Nada mudou.', 'Nothing changed.')
  const { items, missing } = pickRemoved(home, targets)
  const problems = missing.map((t) => tx(`Não há remoção guardada de ${t}.`, `There is no removal kept for ${t}.`))
  if (!items.length && !missing.length) problems.push(tx(`Não há nada para trazer de volta: o ${CLI} remove ainda não tirou nada.`, `There is nothing to bring back: ${CLI} remove has not taken anything out yet.`))
  for (const r of items) {
    const why = undoProblem(r, ctl)
    if (why) problems.push(`${r.name}: ${why}`)
  }
  const engine = problems.length ? null : await openEngine({ changes: !flags.dryRun, home })
  if (!problems.length && !engine) return 1
  for (const r of engine ? items : []) {
    const item = engine!.c.index.byId[r.catalogId ?? '']
    if (isBlockedItem(item)) problems.push(tx(`${r.name}: bloqueado pela nossa revisão. ${blockedNote(item, 'pt')}`, `${r.name}: blocked by our review. ${blockedNote(item, 'en')}`))
  }
  if (problems.length) {
    for (const p of problems) fail(wrap(p, 2))
    say(c.dim('  ' + unchanged))
    return 1
  }
  if (stopContextChange({ enable: items }, readPolicy())) return 1
  say()
  say('  ' + c.bold(tx('Vai voltar', 'Will come back')))
  for (const r of items) {
    const how = r.kind === 'files' ? tx(`de ${tilde(r.to)} para ${tilde(r.from)}`, `from ${tilde(r.to)} to ${tilde(r.from)}`) : r.kind === 'connector' ? tx(`a configuração guardada volta para ${tilde(leverFile(r.lever))}`, `the kept configuration goes back to ${tilde(leverFile(r.lever))}`) : tx('o Claude Code baixa e instala de novo', 'Claude Code downloads and installs it again')
    say(wrap(`${r.name} (${AI_NAME[r.ai]}): ${how}`, 4))
    if (r.kind !== 'plugin') continue
    if (r.marketplace && !Object.hasOwn(knownMarketplaces(engine!.ctx), r.marketplace.name)) say(c.dim(`      $ claude plugin marketplace add ${quoteArg(r.marketplace.source)}`))
    say(c.dim(`      $ claude plugin install ${quoteArg(r.plugin)} --scope ${r.scope}`))
  }
  if (flags.dryRun) {
    say()
    say(c.bold(tx('  Simulação: nada mudou.', '  Simulation: nothing changed.')) + c.dim(tx(' Para trazer de volta, rode sem --dry-run.', ' To bring it back, run without --dry-run.')))
    return 0
  }
  const stop = await stopped(flags, tx('  Trazer de volta agora? [s/N] ', '  Bring it back now? [y/N] '), unchanged)
  if (stop !== null) return stop
  say()
  const back: Removed[] = []
  for (const r of items) {
    const error = await bringBackRemoved(r, engine!, ctl)
    if (error) say(c.red(wrap(`${r.name}: ${error}`, 2)))
    else {
      back.push(r)
      say(c.green(wrap(tx(`✓ ${r.name}: voltou para o ${AI_NAME[r.ai]}`, `✓ ${r.name}: back in ${AI_NAME[r.ai]}`), 2)))
    }
  }
  forgetRemoved(home, back)
  await engine!.done()
  if (back.length) say(c.dim(tx(`  Vale numa sessão nova do ${and(back.map((r) => r.ai))}.`, `  Takes effect in a new ${and(back.map((r) => r.ai))} session.`)))
  if (back.length && readRemovals(home).length) say(c.dim(tx(`  Há remoções mais antigas guardadas: ${CLI} remove --undo traz a próxima.`, `  Older removals are kept: ${CLI} remove --undo brings the next one.`)))
  return back.length === items.length ? 0 : 1
}

export const cmdRemove = (targets: string[], flags: Flags) => remove(openController(), targets, flags)
