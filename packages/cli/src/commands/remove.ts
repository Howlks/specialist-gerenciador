// specialist-agent remove <targets> [--ai <ai>] [--yes] [--dry-run], and remove --undo [<targets>]: takes skills, connectors, plugins,
// mods and agents out of any AI. The other AIs' rules are in the core (`@specialist-agent/core/node/remove-from-ai`); a
// Claude Code item goes through the window's own code (core/cli-update-and-list.md R9 to R12), which keeps registry.json right.
// A copy stays in ~/.specialist-agent (trash or removed), and `--undo` brings it back.
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import { connectorItems, itemsBehind } from '@specialist-agent/core/connector-items'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { knownMarketplaces, lonelyMarketplace } from '@specialist-agent/core/node/marketplaces'
import { type PluginOffer, offerRuns } from '@specialist-agent/core/node/plugin-offer'
import { forgetRemoved, pickRemoved, readRemovals, recordRemoval, type Removed } from '@specialist-agent/core/node/removals'
import { folderMark } from '@specialist-agent/core/node/folder-mark'
import { REMOVABLE, planRemoval, runRemoval, type Removal } from '@specialist-agent/core/node/remove-from-ai'
import type { CatalogItem } from '@specialist-agent/core/types'
import { localize } from '@specialist-agent/manager/agent/catalog'
import type { Entry, Job } from '@specialist-agent/manager/shared/types'
import { join } from 'node:path'
import { AIS, AI_NAME, isProtected, readJson, type Ai, type ContextItem, type Lever } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { aiValues, openController, readAi } from '../context-controller.ts'
import { shownConfig } from '../connector-shown.ts'
import { findEntries, kindOf, typedId } from '../installed.ts'
import { langOf, say as tx } from '../lang.ts'
import { openEngine, printPolicyRefused, type Engine } from '../manager-engine.ts'
import { contextPolicy, stopContextChange, type ContextPolicy } from '../policy.ts'
import { bringBackRemoved, npmInstall, offerVersion, pluginOfferNow, ruleReturn, undoProblem } from '../removals.ts'
import { showTarget } from './rules-install.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, quoteArg, say, tilde, wrap } from '../ui.ts'

const nothing = () => tx('Nada foi removido.', 'Nothing was removed.')
/** The names of the AIs, always in the same order. */
const and = (ais: Iterable<Ai>) => {
  const all = new Set<Ai>(ais)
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

/** The record of another AI's item, which leaves by the core's own code. */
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
  // One command is one removal: `--undo` brings back all of it.
  const at = new Date().toISOString()
  const engine = forClaude.length && !problems.length ? await openEngine({ changes: !flags.dryRun, home, at }) : null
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
  const leave = [...plan.removals.map((r) => r.item), ...entries.map((e) => ({ id: typedId(e), name: e.name, catalogId: e.itemId ?? undefined, ...(e.runs ? { runs: e.runs } : {}) }))]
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

  let recorded = 0
  const touched = new Set<Ai>()
  let failed = false
  const line = (ok: boolean, text: string) => (ok ? say(c.green(wrap(`✓ ${text}`, 2))) : say(c.red(wrap(text, 2))))
  const results = runRemoval(ctl, plan, { lang: langOf() })
  say()
  for (const r of results) {
    line(r.ok, `${r.removal.item.name}: ${r.ok ? `${r.removal.item.kind === 'mcp' ? tx('cópia em', 'copy in') : tx('foi para', 'went to')} ${tilde(r.to!)}` : r.error}`)
    if (!r.ok) {
      failed = true
      continue
    }
    for (const x of [r.removal.ai, ...r.removal.alsoIn]) touched.add(x)
    const record = otherRecord(r.removal, r.to!)
    if (record) recordRemoval(home, [record], at), recorded++
  }
  let refused = 0
  for (const e of entries) {
    let job: Job | null
    try {
      job = await engine!.run((await engine!.call('remove', e.key, 'terminal')) as Job | null)
    } catch (err) {
      refused = printPolicyRefused(err)
      break
    }
    // The job says "done" with a step that needs the person too: the list is what tells whether it left.
    const ok = job?.state === 'done' && !engine!.c.entryByKey(e.key)
    // Claude Code's own code wrote the record in the step that took the item out.
    const r = engine!.removed.get(e.key)
    if (r) recorded++
    if (!ok) failed = true
    else touched.add('claude')
    const copy = r?.kind === 'files' ? r.to : r?.kind === 'connector' ? r.copy : undefined
    line(ok, `${e.name}: ${!ok ? tx('não saiu. O erro está acima.', 'it was not removed. The error is above.') : !copy ? tx('removido', 'removed') : `${e.source === 'mcp' ? tx('cópia em', 'copy in') : tx('foi para', 'went to')} ${tilde(copy)}`}`)
  }
  await engine?.done()
  if (touched.size) say(c.dim(tx(`  Vale numa sessão nova do ${and(touched)}.`, `  Takes effect in a new ${and(touched)} session.`)))
  if (recorded) say(c.dim(tx(`  Para trazer de volta: ${CLI} remove --undo`, `  To bring it back: ${CLI} remove --undo`)))
  return failed || refused ? 1 : 0
}

/** Where an item goes back to: its AI, or the computer for a program, an app folder and a mark. */
const placeOf = (r: Removed) => (r.kind === 'rule' ? and(new Set(r.ais)) : r.ai ? AI_NAME[r.ai] : tx('computador', 'computer'))
/** The window records the catalog's name in one language: the terminal shows its own. */
const nameIn = (engine: Engine | null, r: Removed) => {
  const item = r.kind === 'connector' || r.kind === 'rule' ? undefined : engine?.c.installedIndex.byId[r.catalogId ?? '']
  return item ? localize(item, langOf()).name : r.name
}
/** The window of older versions removed without a record: said, instead of leaving the person looking for it. */
const noRecord = () => tx('O que uma versão antiga da janela removeu não tem registro e não volta por aqui: procure na lixeira do sistema e em ~/.specialist-agent (trash e removed).', 'What the window of an older version removed has no record and does not come back from here: look in the system trash and in ~/.specialist-agent (trash and removed).')

/** A rule's record has only its name, which is its id in the catalog and what the policy knows (core/team-policy.md R22). */
const catalogIdOf = (r: Removed) => (r.kind === 'rule' ? r.name : r.catalogId)
/** What each plugin would come back as; null when it cannot be known. */
type Offers = ReadonlyMap<Removed, PluginOffer | null>
/**
 * What would come back, as the catalog knows it: by its name and by what it runs (core/team-policy.md R21). A connector is read from
 * its kept copy, and a plugin from what its marketplace has now, which is what gets installed (R23): `null` when nobody can read it.
 */
function comesBack(r: Removed, items: readonly CatalogItem[], offers: Offers) {
  const offer = offers.get(r)
  const runs = r.kind === 'connector' ? connectorItems(readJson(r.copy, null), items, r.name) : r.kind === 'plugin' ? ((offer && offerRuns(offer, items)) ?? null) : (r.runs ?? [])
  return { catalogId: catalogIdOf(r), runs }
}
/** A plugin that may not come back as it left: both versions, before the question. */
const versions = (left: string | undefined, now: string | null) =>
  [
    left ? tx(`Saiu na versão ${left}`, `It left in version ${left}`) : tx('A versão que saiu não foi anotada', 'The version that left was not noted'),
    now ? tx(`volta na ${now}, a que o marketplace tem agora.`, `it comes back in ${now}, the one the marketplace has now.`) : tx('não consegui saber qual o marketplace tem agora: pode voltar em outra.', 'I could not tell which one the marketplace has now: it may come back in another.'),
  ].join(tx(' e ', ' and '))

/** What an item would bring, as it is on the disk now: a copy changed while the question was open is not the one shown. A plugin has its own check. */
const kept = (r: Removed, ctl: ContextController) =>
  r.kind === 'files' ? folderMark(r.to) : r.kind === 'connector' ? JSON.stringify(readJson(r.copy, null)) : r.kind === 'rule' ? JSON.stringify(ruleReturn(r, ctl)) : ''

/** `remove --undo`: the last removal, from the window or from here, or the last one of each name. */
async function undo(ctl: ContextController, targets: string[], flags: Flags, readPolicy: () => ContextPolicy): Promise<number> {
  if (flags.ai) throw new UsageError(tx('Use --undo sem --ai: cada item volta para a IA de onde saiu.', 'Use --undo without --ai: each item goes back to the AI it left.'))
  const { home } = ctl.environment
  const unchanged = tx('Nada mudou.', 'Nothing changed.')
  const { items, missing } = pickRemoved(home, targets)
  const problems = missing.map((t) => tx(`Não há remoção guardada de ${t}.`, `There is no removal kept for ${t}.`))
  if (!items.length && !missing.length) problems.push(tx('Não há nada para trazer de volta: nenhuma remoção guardada.', 'There is nothing to bring back: no removal is kept.'))
  if (problems.length) problems.push(noRecord())
  for (const r of items) {
    const why = undoProblem(r, ctl)
    if (why) problems.push(`${r.name}: ${why}`)
  }
  const engine = problems.length ? null : await openEngine({ changes: !flags.dryRun, home })
  if (!problems.length && !engine) return 1
  const offers = new Map<Removed, PluginOffer | null>()
  for (const r of engine ? items : []) {
    if (r.kind === 'plugin') offers.set(r, await pluginOfferNow(r, engine!))
    const { byId } = engine!.c.index
    // With nothing to read, our review goes by what the plugin ran when it left.
    const back = comesBack(r, Object.values(byId), offers)
    const item = itemsBehind({ ...back, runs: back.runs ?? r.runs }).map((id) => byId[id]).find(isBlockedItem)
    if (item) problems.push(tx(`${nameIn(engine, r)}: bloqueado pela nossa revisão. ${blockedNote(item, 'pt')}`, `${nameIn(engine, r)}: blocked by our review. ${blockedNote(item, 'en')}`))
  }
  if (problems.length) {
    for (const p of problems) fail(wrap(p, 2))
    say(c.dim('  ' + unchanged))
    return 1
  }
  /** By the copies as they are now. */
  const refused = () => {
    const policy = readPolicy()
    const known = Object.values(policy.byId)
    return stopContextChange({ enable: items.map((r) => ({ id: r.id, name: r.name, ...comesBack(r, known, offers) })) }, policy)
  }
  if (refused()) return 1
  const shown = new Map(items.map((r) => [r, kept(r, ctl)]))
  say()
  say('  ' + c.bold(tx('Vai voltar', 'Will come back')))
  for (const r of items) {
    if (r.kind === 'rule') {
      say(wrap(tx(`${r.name} (regra)`, `${r.name} (rule)`), 4))
      // Two rules of one file: the second goes in over the first, and not over the file as it was.
      const alone = items.filter((x) => x.kind === 'rule' && x.from === r.from).length === 1
      for (const t of ruleReturn(r, ctl)?.targets ?? []) showTarget(alone ? t : { ...t, exact: undefined }, !!r.project)
      continue
    }
    const how = r.kind === 'files' ? tx(`de ${tilde(r.to)} para ${tilde(r.from)}`, `from ${tilde(r.to)} to ${tilde(r.from)}`) : r.kind === 'connector' ? tx(`a configuração guardada volta para ${tilde(leverFile(r.lever))}`, `the kept configuration goes back to ${tilde(leverFile(r.lever))}`) : r.kind === 'npm' ? tx('o npm baixa e instala de novo', 'npm downloads and installs it again') : r.kind === 'mark' ? tx('volta a marca de instalado', 'the installed mark comes back') : tx('o Claude Code baixa e instala de novo', 'Claude Code downloads and installs it again')
    say(wrap(`${nameIn(engine, r)} (${placeOf(r)}): ${how}`, 4))
    if (r.kind === 'connector') say(wrap(tx('Roda: ', 'Runs: ') + shownConfig(readJson(r.copy, null), home), 6))
    if (r.kind === 'plugin') {
      const same = comesBack(r, Object.values(engine!.c.index.byId), offers).runs
      if (same?.length) say(wrap(tx(`Os conectores dele rodam o mesmo que: ${same.join(', ')}`, `Its connectors run the same as: ${same.join(', ')}`), 6))
    }
    if (r.kind === 'npm') say(c.dim(`      $ npm ${npmInstall(r).map(quoteArg).join(' ')}`))
    if (r.kind !== 'plugin') continue
    const now = offerVersion(offers.get(r))
    if (now && now === r.version) say(c.dim(wrap(tx(`Volta na mesma versão em que saiu: ${now}.`, `It comes back in the version that left: ${now}.`), 6)))
    else say(c.yellow(wrap(versions(r.version, now), 6)))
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
  if (refused()) return 1
  say()
  // All before the first one: two rules of one file change what the other finds.
  const same = new Set(items.filter((r) => kept(r, ctl) === shown.get(r)))
  const back: Removed[] = []
  for (const r of items) {
    const error = same.has(r) ? await bringBackRemoved(r, engine!, ctl, offers.get(r)) : tx('a cópia guardada mudou desde a pergunta. Nada voltou: rode de novo para ver o que volta', 'the kept copy changed since the question. Nothing came back: run this again to see what comes back')
    if (error) say(c.red(wrap(`${nameIn(engine, r)}: ${error}`, 2)))
    else {
      back.push(r)
      say(c.green(wrap(tx(`✓ ${nameIn(engine, r)}: voltou para o ${placeOf(r)}`, `✓ ${nameIn(engine, r)}: back in ${r.ai ? '' : 'the '}${placeOf(r)}`), 2)))
    }
  }
  forgetRemoved(home, back)
  await engine!.done()
  const ais = new Set(back.flatMap((r) => (r.kind === 'rule' ? r.ais : (r.ai ?? []))))
  if (ais.size) say(c.dim(tx(`  Vale numa sessão nova do ${and(ais)}.`, `  Takes effect in a new ${and(ais)} session.`)))
  if (back.length && readRemovals(home).length) say(c.dim(tx(`  Há remoções mais antigas guardadas: ${CLI} remove --undo traz a próxima.`, `  Older removals are kept: ${CLI} remove --undo brings the next one.`)))
  return back.length === items.length ? 0 : 1
}

export const cmdRemove = (targets: string[], flags: Flags) => remove(openController(), targets, flags)
