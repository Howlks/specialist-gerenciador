// specialist-agent update [<item>...|--all] [--ai <ai>] [--dry-run] [--yes] [--explain]: what has a newer version, what it changes and
// the update, by the window's own code (core/cli-update-and-list.md). With no item and no --all it only lists.
import { UNREAD } from '@specialist-agent/core/change-check'
import { blockedNote } from '@specialist-agent/core/filters'
import { pinnedNpm } from '@specialist-agent/core/pinning'
import type { RunStep } from '@specialist-agent/manager/agent/jobs'
import { releasedCommit } from '@specialist-agent/manager/agent/status'
import { afterUpdate } from '@specialist-agent/manager/shared/policy'
import type { Changelog, Entry, Job, StatusInfo } from '@specialist-agent/manager/shared/types'
import { AI_NAME } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { readAi } from '../context-controller.ts'
import { getCatalog } from '../context.ts'
import { aiOf, findEntries, kindOf, ofAi, statusText, typedId, versionOf, whyUnknown } from '../installed.ts'
import { langOf, say as tx } from '../lang.ts'
import { type Engine, openEngine, printPolicyRefused } from '../manager-engine.ts'
import { cliPolicy, contextRefusals, refusalLine } from '../policy.ts'
import { notesLines, releaseLines } from '../release-lines.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, quoteArg, say, wrap } from '../ui.ts'

const label = (e: Entry) => `${e.name} (${e.ai ? `${kindOf(e)}, ${aiOf(e)}` : kindOf(e)})`

/** Why an item does not update; `problem` when the person asked for it by name and it cannot be done. */
interface Left {
  text: string
  problem: boolean
}

/** The status with the version the person skipped, or null when the item was not checked. */
const statusOf = ({ c: ctl }: Engine, e: Entry): StatusInfo | null => ctl.stateForWindow().statuses[e.key] ?? null

/** Decides one item, in the order the reasons matter: what is not allowed, then what there is to do. null: it updates. */
function leftOut(engine: Engine, e: Entry, sources: ReturnType<typeof cliPolicy>, named: boolean): Left | null {
  const { byId } = engine.c.index
  const m = byId[e.itemId || '']
  const no = (text: string, problem = false): Left => ({ text, problem })
  // By the version that would come in, not by the installed one (core/team-policy.md R23).
  const { runs } = afterUpdate(e, engine.c.statusInfo(e.key))
  const { blocked, refused: all, unread } = contextRefusals({ enable: [{ id: e.key, name: e.name, catalogId: e.itemId ?? undefined, ...(runs === undefined ? {} : { runs }) }] }, { sources, byId })
  const bad = byId[blocked[0] ?? '']
  const as = bad && bad !== m ? tx(` (vem nele com outro nome: ${bad.name})`, ` (it is in here under another name: ${bad.en?.name ?? bad.name})`) : ''
  if (bad) return no(tx(`bloqueado pela nossa revisão${as}. ${blockedNote(bad, 'pt')}`, `blocked by our review${as}. ${blockedNote(bad, 'en')}`).trim(), true)
  const [refused] = all
  if (refused) return no(tx(`a política não deixa: ${refusalLine(refused, byId)}`, `the policy does not allow it: ${refusalLine(refused, byId)}`), true)
  if (unread.length) return no(tx(`a política não deixa: ${UNREAD.pt}`, `the policy does not allow it: ${UNREAD.en}`), true)
  const s = statusOf(engine, e)
  if (e.alwaysLatest) return no(statusText({ status: 'current', reason: 'latest' }))
  if (!e.can.update) return no(tx('não atualiza por aqui: a versão dele não é acompanhada', 'does not update from here: its version is not tracked'), true)
  if (s?.status === 'update') return null
  // A skipped version comes back only when the person names the item.
  if (s?.ignored) return named ? null : no(statusText(s))
  if (s?.status === 'discontinued') return no(tx('os autores arquivaram este projeto, e ele não recebe mais correções', 'its authors archived this project, and it no longer gets fixes'))
  if (!s || s.status === 'unknown') return whyUnknown(s) ? no(whyUnknown(s)!, true) : named ? null : no(tx('a versão deste item não pode ser verificada sozinha', "this item's version can't be checked automatically"))
  return no(statusText(s))
}

const commandOf = (s: RunStep) => (s.k === 'shell' || s.k === 'copy' ? s.cmd! : s.k === 'exec' ? [s.file!, ...(s.args ?? [])].map(quoteArg).join(' ') : null)

/** The commands of an update, as they will run. A plugin's belong to Claude Code, which its step runs. */
function commandsOf({ c: ctl }: Engine, e: Entry): string[] {
  if (e.source === 'plugin') return [...(e.marketplace ? [`claude plugin marketplace update ${e.marketplace}`] : []), `claude plugin update ${e.id}${e.scope && e.scope !== 'user' ? ` --scope ${e.scope}` : ''}`]
  return ctl.ops.updateSteps(e, ctl.index.byId[e.itemId || ''] ?? null, { lang: langOf(), pc: ctl.hw?.pc ?? null, status: ctl.statusInfo(e.key) }).map(commandOf).filter((x): x is string => !!x)
}

async function printPlan(engine: Engine, ready: readonly Entry[], explain: boolean): Promise<void> {
  const { byId } = engine.c.index
  const logs = await Promise.all(ready.map((e) => (engine.call('changelog', e.key) as Promise<Changelog | null>).catch(() => null)))
  say()
  say('  ' + c.bold(tx('Vai atualizar', 'Will be updated')))
  ready.forEach((e, n) => {
    const to = statusOf(engine, e)?.latest ?? engine.c.statusInfo(e.key)?.latest ?? tx('a mais nova', 'the newest')
    const m = byId[e.itemId || '']
    const from = releasedCommit(e, m) ? tx('Versão revisada por nós.', 'A version we reviewed.') : e.npm && pinnedNpm(m, e.npm) ? tx('A versão que o nosso catálogo instala.', 'The version our catalog installs.') : tx('A mais nova do projeto, que não revisamos.', 'The newest of the project, which we did not review.')
    say()
    say(`    ${c.bold(label(e))}: ${versionOf(e) ?? '?'} → ${to}`)
    say(c.dim(wrap(from, 6)))
    if (e.alsoIn?.length) say(c.dim(wrap(tx(`A mesma pasta é lida por: ${e.alsoIn.map((x) => AI_NAME[x]).join(', ')}.`, `The same folder is read by: ${e.alsoIn.map((x) => AI_NAME[x]).join(', ')}.`), 6)))
    const log = logs[n]
    for (const l of log?.release ? releaseLines(log.release, { explain }) : log ? notesLines(log) : []) {
      if (l.kind === 'text') say('        ' + l.text)
      else say(l.kind === 'warn' ? c.yellow(wrap('! ' + l.text, 6)) : wrap(l.text, 6))
    }
    if (!explain && log?.release && 'files' in log.release.text && log.release.text.files.length) say(c.dim(wrap(tx(`Para ler o texto: ${CLI} update ${quoteArg(typedId(e))} --dry-run --explain`, `To read the text: ${CLI} update ${quoteArg(typedId(e))} --dry-run --explain`), 6)))
    for (const cmd of commandsOf(engine, e)) say(c.dim(`      $ ${cmd}`))
  })
}

const printLeft = (left: readonly { e: Entry; why: Left }[]) => {
  for (const { e, why } of left) say(c.dim(wrap(`- ${label(e)}: ${why.text}`, 4)))
}

export async function cmdUpdate(targets: string[], flags: Flags): Promise<number> {
  if (flags.all && targets.length) throw new UsageError(tx('Use os itens ou --all, não os dois.', 'Use the items or --all, not both.'))
  const ai = readAi(flagText(flags, 'ai'))
  const sources = cliPolicy()
  const asked = targets.length > 0 || !!flags.all
  // The newest catalog says which version was reviewed; without it (no internet) the one here counts.
  if (!process.env.SA_NO_NET) await getCatalog({ update: true })
  const engine = await openEngine({ changes: asked && !flags.dryRun })
  if (!engine) return 1
  const { c: ctl } = engine
  const mine = ctl.entries.filter(ofAi(ai))
  const missing = targets.filter((t) => !findEntries(mine, t).length)
  if (missing.length) {
    for (const t of missing) fail(wrap(tx(`Não achei ${t} entre o que está instalado. Veja a lista: ${CLI} list`, `Could not find ${t} among what is installed. See the list: ${CLI} list`), 2))
    say(c.dim(tx('  Nada mudou.', '  Nothing changed.')))
    return 1
  }
  const chosen = targets.length ? [...new Set(targets.flatMap((t) => findEntries(mine, t)))] : mine.filter((e) => e.can.update)
  const checked = chosen.filter((e) => e.can.update)
  if (checked.length) {
    say(c.dim(tx(`  Verificando ${checked.length} ${checked.length === 1 ? 'item' : 'itens'}...`, `  Checking ${checked.length} ${checked.length === 1 ? 'item' : 'items'}...`)))
    await ctl.checkUpdates({ keys: checked.map((e) => e.key) })
  }
  const ready: Entry[] = []
  const left: { e: Entry; why: Left }[] = []
  for (const e of chosen) {
    const why = leftOut(engine, e, sources, targets.length > 0)
    if (why) left.push({ e, why })
    else ready.push(e)
  }
  if (targets.length && left.some((x) => x.why.problem)) {
    for (const { e, why } of left.filter((x) => x.why.problem)) fail(wrap(`${label(e)}: ${why.text}`, 2))
    say(c.dim(tx('  Nada mudou.', '  Nothing changed.')))
    return 1
  }
  // Up to date is the usual answer: with --all, only what has something to say is listed.
  const told = targets.length ? left : left.filter(({ e, why }) => why.problem || statusOf(engine, e)?.status !== 'current' || statusOf(engine, e)?.ignored)
  if (!ready.length) {
    say(c.green(wrap(targets.length ? tx('Nada para atualizar:', 'Nothing to update:') : tx('Tudo o que dá para verificar está atualizado.', 'Everything that can be checked is up to date.'), 2)))
    printLeft(told)
    return 0
  }
  if (ready.some((e) => ctl.index.byId[e.itemId || '']?.i.t === 'repo')) await ctl.detectHw()
  if (!asked) {
    say()
    say('  ' + c.bold(tx('Têm versão nova', 'Have a newer version')))
    for (const e of ready) say(wrap(`${label(e)}: ${versionOf(e) ?? '?'} → ${statusOf(engine, e)?.latest ?? '?'}  ${c.dim(typedId(e))}`, 4))
    printLeft(told)
    say()
    say(wrap(tx(`Para atualizar: ${CLI} update <item> ou ${CLI} update --all`, `To update: ${CLI} update <item> or ${CLI} update --all`), 2))
    return 0
  }
  await printPlan(engine, ready, !!flags.explain)
  if (told.length) {
    say()
    say('  ' + c.bold(tx('Ficam como estão', 'Stay as they are')))
    printLeft(told)
  }
  say()
  if (flags.dryRun) {
    say(c.bold(tx('  Simulação: nada foi atualizado.', '  Simulation: nothing was updated.')) + c.dim(tx(' Para atualizar, rode sem --dry-run.', ' To update, run without --dry-run.')))
    return 0
  }
  if (!flags.yes) {
    const answer = await ask(tx('  Atualizar agora? [s/N] ', '  Update now? [y/N] '))
    if (nobodyAnswered(answer)) {
      fail('  ' + noTerminalText(tx('Nada foi atualizado.', 'Nothing was updated.')))
      return 1
    }
    if (!isYes(answer)) {
      say(tx('  Cancelado. Nada foi atualizado.', '  Canceled. Nothing was updated.'))
      return 0
    }
    say()
  }
  let job: Job | null
  try {
    job = await engine.run((await engine.call('update', ready.map((e) => e.key), 'terminal')) as Job | null)
  } catch (err) {
    return printPolicyRefused(err)
  }
  await engine.done()
  say()
  const previous = ctl.stateForWindow().previous
  const back: string[] = []
  let failed = !job
  for (const e of ready) {
    const r = job?.results[e.key]
    const now = ctl.entryByKey(e.key)
    if (r === 'ok') say(c.green(wrap(`✓ ${e.name}: ${versionOf(e) ?? '?'} → ${(now && versionOf(now)) ?? '?'}`, 2)))
    else if (r === 'manual') say(c.yellow(wrap(tx(`${e.name}: termine pelo passo mostrado acima.`, `${e.name}: finish with the step shown above.`), 2)))
    else {
      failed = true
      say(c.red(wrap(tx(`${e.name}: não atualizou. O erro está acima.`, `${e.name}: it was not updated. The error is above.`), 2)))
    }
    if (r === 'ok' && previous?.[e.key]) back.push(`${CLI} rollback ${quoteArg(typedId(e))}`)
  }
  if (back.length) {
    say(c.dim(tx('  Para voltar à versão de antes:', '  To go back to the version before:')))
    for (const b of back) say(c.dim('    ' + b))
  }
  if (ready.some((e) => e.ai)) say(c.dim(tx('  Vale numa sessão nova da IA.', '  Takes effect in a new session of the AI.')))
  return failed ? 1 : 0
}
