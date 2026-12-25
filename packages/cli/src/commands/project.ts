// specialist-agent project: the specialist.json of the open project against Claude Code. It shows what is missing,
// extra and at another commit, installs the missing items after a yes (or opens their plan in the manager), and offers
// to stash the extra items and to apply the manifest's profile. --check reads only the file, for CI; --write builds the
// file from what Claude Code has. The manifest's format, checks and comparison are specialist-context's.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { loadPolicy, type LoadedPolicy } from '@specialist-agent/core/node/policy'
import { whatIsThere } from '@specialist-agent/core/node/remove-from-ai'
import { auditPolicy, heldItems } from '@specialist-agent/core/policy'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps } from '@specialist-agent/core/resolve'
import { currentOS } from '@specialist-agent/core/hardware'
import { type ContextController, judged } from '@specialist-agent/core/node/context-controller'
import type { Catalog, OS } from '@specialist-agent/core/types'
import {
  AI_NAME,
  PROJECT_MANIFEST_FILE,
  analyzedCommit,
  checkProjectManifest,
  parseProjectManifest,
  pinMatch,
  projectManifestText,
  projectProfile,
  readTextStrict,
  writeText,
  type Catalog as ContextCatalog,
  type ContextItem,
  type ProjectDiff,
  type ProjectEntry,
  type ProjectManifest,
  type ProjectProblem,
} from 'specialist-context'
import { UsageError, flagName, type Flags } from '../args.ts'
import { askAgent } from '../agent/open.ts'
import { agentPaths } from '../agent/paths.ts'
import { USER_DIR, catalogNote, getCatalog, needsNewerText } from '../context.ts'
import { openController } from '../context-controller.ts'
import { printPlan } from '../install/print.ts'
import { cliPolicy, printRefused, stopBeforeManager, stopContextChange, type ContextPolicy } from '../policy.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, say, tilde, wrap } from '../ui.ts'
import { confirmAndRun, installPlan, planAdvanced } from './install.ts'
import { showChange } from './library.ts'
import { sameChange } from './profile.ts'
import { say as tx } from '../lang.ts'
import { auditForDisplay, printAudit } from './policy.ts'

/** The manifest is compared with Claude Code: almost every catalog command installs into it. */
const AI = 'claude' as const

const short = (commit: string) => commit.slice(0, 7)
const asContextCatalog = (catalog: Catalog): ContextCatalog | null | undefined => withNewer(catalog) as unknown as ContextCatalog

export interface ProjectOptions {
  /** The project folder (the current one by default). */
  folder?: string
  /** The catalog already loaded; without it, the terminal's (downloaded first with --update). */
  catalog?: Catalog
  /** The controller for the catalog (the home folder's by default). */
  controller?: (catalog: Catalog) => ContextController
  os?: OS
  /** The policies of `--check`, valid or not (tests; the project's and the machine's by default). */
  policy?: LoadedPolicy
}

/** The file's text, or null when there is none. A file that cannot be read stops with its path. */
function readManifest(file: string): string | null {
  try {
    return readTextStrict(file)
  } catch (err) {
    throw Object.assign(new Error(err instanceof Error ? err.message : String(err)), { userInput: true })
  }
}

function header(file: string, extra = ''): void {
  say()
  say(`  ${c.bold(PROJECT_MANIFEST_FILE)} ${c.dim(tilde(file))}${extra}`)
}

const printProblems = (problems: readonly ProjectProblem[]) => problems.forEach((p) => fail(wrap('✗ ' + p.message, 4)))

/** --check: only the file, the catalog and the policies, without reading the machine. Exit 1 with any problem. */
function check(file: string, catalog: Catalog, policy: LoadedPolicy, json: boolean): number {
  const source = readManifest(file)
  const r = checkProjectManifest(source, asContextCatalog(catalog))
  // The check keeps the manifest back on a commit problem: the policy still judges the items it lists.
  const manifest = r.manifest ?? parseProjectManifest(source, asContextCatalog(catalog)).manifest
  const { byId } = indexCatalog(withNewer(catalog))
  const listed = resolveDeps(manifest?.items.map((e) => e.id) ?? [], byId)
  const audit = policy.files.length ? auditPolicy(policy.files, policy.sources, byId, { kind: 'manifest', present: listed.ids, why: listed.why }) : null
  const failed = r.problems.length > 0 || audit?.ok === false
  if (json) {
    process.stdout.write(JSON.stringify({ version: 1, ok: !failed, items: manifest?.items.length ?? 0, problems: r.problems, warnings: r.warnings, policy: audit && auditForDisplay(audit) }, null, 2) + '\n')
    return failed ? 1 : 0
  }
  header(file)
  printProblems(r.problems)
  for (const w of r.warnings) say(c.yellow(wrap('! ' + w.message, 4)))
  if (audit) printAudit(audit, byId)
  say()
  if (r.problems.length) {
    fail(tx(`  ${r.problems.length === 1 ? '1 problema' : `${r.problems.length} problemas`} no ${PROJECT_MANIFEST_FILE}.`, `  ${r.problems.length === 1 ? '1 problem' : `${r.problems.length} problems`} in ${PROJECT_MANIFEST_FILE}.`))
    return 1
  }
  if (failed) {
    fail('  ' + tx(`O ${PROJECT_MANIFEST_FILE} não segue a política.`, `The ${PROJECT_MANIFEST_FILE} does not follow the policy.`))
    return 1
  }
  const n = r.manifest?.items.length ?? 0
  say(c.green(tx(`  ✓ O ${PROJECT_MANIFEST_FILE} está certo: ${n === 1 ? '1 item' : `${n} itens`}.`, `  ✓ ${PROJECT_MANIFEST_FILE} is right: ${n === 1 ? '1 item' : `${n} items`}.`)))
  return 0
}

/** The file's text without a leading BOM and with LF line endings, as projectManifestText writes it. */
const plainText = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s).replace(/\r\n/g, '\n')
const sameText = (previous: string, text: string) => plainText(previous) === text

/** --write: the file from the Claude Code items linked to the catalog, keeping `profile` and `budget`. */
async function write(file: string, ctl: ContextController, catalog: Catalog, flags: Flags): Promise<number> {
  const previous = readManifest(file)
  const found = ctl.projectEntries()
  // specialist.json is shared with the repository: a private id only stays when the person had already written it there.
  const { byId } = indexCatalog(catalog)
  const written = new Set(previous === null ? [] : (parseProjectManifest(previous, asContextCatalog(catalog)).manifest?.items ?? []).map((e) => e.id))
  const own = found.entries.filter((e) => isPrivate(byId[e.id]) && !written.has(e.id)).map((e) => e.id)
  const entries = found.entries.filter((e) => !own.includes(e.id))
  const { leftOut } = found
  let text: string
  try {
    text = projectManifestText(entries, previous)
  } catch (err) {
    header(file)
    fail(wrap(err instanceof Error ? err.message : String(err), 2))
    say(tx('  Nada foi gravado.', '  Nothing was written.'))
    return 1
  }
  header(file, previous === null ? c.dim(tx('  (novo)', '  (new)')) : '')
  say()
  for (const line of text.trimEnd().split(/\r?\n/)) say('    ' + line)
  if (own.length) {
    say()
    say(c.yellow(wrap(tx(`Ficaram de fora porque são do catálogo privado: ${own.join(', ')}. Para incluir, escreva o id no arquivo.`, `Left out because they are from the private catalog: ${own.join(', ')}. To include one, write its id in the file.`), 2)))
  }
  if (leftOut.length) {
    say()
    say(c.yellow(wrap(tx(`Ficaram de fora porque não consegui ler o commit instalado (${leftOut.length}): ${leftOut.join(', ')}`, `Left out because the installed commit could not be read (${leftOut.length}): ${leftOut.join(', ')}`), 2)))
  }
  say()
  if (previous !== null && sameText(previous, text)) {
    say(c.dim(tx('  O arquivo já está assim. Nada mudou.', '  The file is already like this. Nothing changed.')))
    return 0
  }
  if (flags.dryRun) {
    say(c.bold(tx('  Simulação: nada foi gravado.', '  Simulation: nothing was written.')) + c.dim(tx(' Para gravar, rode sem --dry-run.', ' To write it, run without --dry-run.')))
    return 0
  }
  const answer = flags.yes ? 'y' : await ask(tx(`  Gravar o ${PROJECT_MANIFEST_FILE}? [s/N] `, `  Write ${PROJECT_MANIFEST_FILE}? [y/N] `))
  if (nobodyAnswered(answer)) {
    fail('  ' + noTerminalText(tx('Nada foi gravado.', 'Nothing was written.')))
    return 1
  }
  if (!isYes(answer)) {
    say(tx('  Cancelado. Nada foi gravado.', '  Canceled. Nothing was written.'))
    return 0
  }
  // A file checked out with CRLF (core.autocrlf on Windows) keeps its line endings.
  writeText(file, previous !== null && previous.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text, { expected: previous })
  say(c.green(tx(`  ✓ Gravei ${tilde(file)}.`, `  ✓ Wrote ${tilde(file)}.`)))
  return 0
}

const itemsText = (n: number) => (n === 1 ? '1 item' : tx(`${n} itens`, `${n} items`))

function showLists(file: string, manifest: ProjectManifest, diff: ProjectDiff): void {
  header(file, c.dim(tx(` · ${itemsText(manifest.items.length)} · comparado com o ${AI_NAME[AI]}`, ` · ${itemsText(manifest.items.length)} · compared with ${AI_NAME[AI]}`)))
  const { missing, extra, otherCommit, unknownCommit, unlinked } = diff
  if (missing.length) say(wrap(`${c.bold(tx(`Faltam (${missing.length})`, `Missing (${missing.length})`))}: ${missing.map((e) => e.id).join(', ')}`, 4))
  if (extra.length) say(wrap(`${c.bold(tx(`Sobram (${extra.length})`, `Extra (${extra.length})`))}: ${extra.map((e) => e.id).join(', ')}`, 4))
  if (otherCommit.length) {
    say(`    ${c.bold(tx(`Em outro commit (${otherCommit.length})`, `At another commit (${otherCommit.length})`))}`)
    for (const o of otherCommit) say(tx(`      ${o.id}: o manifesto pede ${short(o.wanted)}, instalado ${short(o.installed)}`, `      ${o.id}: the manifest asks for ${short(o.wanted)}, installed ${short(o.installed)}`))
    say(c.dim(wrap(tx('O terminal não atualiza itens: atualize pelo gerenciador.', 'The terminal does not update items: update them in the manager.'), 6)))
  }
  if (unknownCommit.length) say(c.yellow(wrap(tx(`Não consegui ler o commit instalado de: ${unknownCommit.join(', ')}`, `Could not read the installed commit of: ${unknownCommit.join(', ')}`), 4)))
  if (!missing.length && !extra.length && !otherCommit.length && !unknownCommit.length) say(c.green(tx(`    ✓ O ${AI_NAME[AI]} já tem o que o ${PROJECT_MANIFEST_FILE} pede.`, `    ✓ ${AI_NAME[AI]} already has what ${PROJECT_MANIFEST_FILE} asks for.`)))
  if (unlinked) say(c.dim(wrap(tx(`${itemsText(unlinked)} do ${AI_NAME[AI]} sem ligação com o catálogo: ${unlinked === 1 ? 'fica como está' : 'ficam como estão'}.`, `${itemsText(unlinked)} of ${AI_NAME[AI]} not linked to the catalog: ${unlinked === 1 ? 'left as it is' : 'left as they are'}.`), 4)))
}

/** R21: the manifest's commit against the analyzed one. The plan never installs the manifest's commit. */
function showCommitNotes(missing: readonly ProjectEntry[], catalog: Catalog): void {
  const notes = missing.flatMap((e) => {
    const a = analyzedCommit(e, asContextCatalog(catalog))
    return a.state === 'differs' || a.state === 'unanalyzed' ? [`${e.id}: ${a.note}`] : []
  })
  if (!notes.length) return
  say()
  say('  ' + c.bold('Commits'))
  for (const n of notes) say(c.yellow(wrap('! ' + n, 4)))
  say(c.dim(wrap(tx('O commit do manifesto nunca é instalado: entra o que o catálogo analisou.', "The manifest's commit is never installed: what the catalog analyzed goes in."), 4)))
}

/**
 * R22: offers to stash the extra items in the library. `--yes` is not an answer. Never removes anything. An explicit
 * store moves a pinned item too, so the pinned ones are left out here.
 */
async function offerStash(ctl: ContextController, diff: ProjectDiff, readPolicy: () => ContextPolicy): Promise<number> {
  // What the policy requires stays on, like a pinned item (core/team-policy.md R15).
  const free = () => {
    const policy = readPolicy()
    const required = new Set(heldItems(diff.extra.map((e) => e.id), policy.byId, policy.sources).map((r) => r.id))
    return diff.extra.filter((e) => !required.has(e.id)).flatMap((e) => e.items)
  }
  const storable = (items: readonly ContextItem[]) => {
    const pinned = pinMatch(ctl.profilesConfig().pinned)
    return items.filter((i) => i.manageable && i.enabled && !i.inLibrary && !i.hasHooks && !pinned(i))
  }
  const stash = storable(free())
  if (!stash.length) return 0
  const seen = new Map(stash.map((i) => [i.id, whatIsThere(ctl, i)]))
  say()
  say(wrap(tx('Os itens que sobram podem ir para a biblioteca: deixam de carregar em toda conversa e nada é apagado.', 'The extra items can go to the library: they stop loading in every conversation and nothing is deleted.'), 2))
  say(wrap(tx(`Itens: ${stash.map((i) => i.name).join(', ')}`, `Items: ${stash.map((i) => i.name).join(', ')}`), 4))
  if (!isYes(await ask(tx('  Guardar esses itens na biblioteca? [s/N] ', '  Store these items in the library? [y/N] ')))) {
    say(tx('  Nada foi guardado.', '  Nothing was stored.'))
    return 0
  }
  // What goes is what was shown: the computer may have changed while the question was open.
  const allowed = new Set(free().map((i) => i.id))
  const same = new Set(storable(ctl.items(AI)).filter((i) => allowed.has(i.id) && seen.get(i.id) === whatIsThere(ctl, i)).map((i) => i.id))
  const named = (list: readonly ContextItem[]) => list.map((i) => i.name).join(', ')
  const held = named(stash.filter((i) => !allowed.has(i.id)))
  const changed = named(stash.filter((i) => allowed.has(i.id) && !same.has(i.id)))
  if (held) say(c.yellow(wrap(tx(`A política agora exige estes itens, e eles ficam como estão: ${held}.`, `The policy now requires these items, so they stay as they are: ${held}.`), 2)))
  if (changed) say(c.yellow(wrap(tx(`Mudaram enquanto você decidia e ficam como estão: ${changed}.`, `Changed while you were deciding, so they stay as they are: ${changed}.`), 2)))
  const ids = stash.map((i) => i.id).filter((id) => same.has(id))
  if (!ids.length) {
    say(tx('  Nada foi guardado.', '  Nothing was stored.'))
    return 1
  }
  const results = ctl.store(ids, { ai: AI })
  results.forEach(showChange)
  say(c.dim(wrap(tx(`Para trazer de volta: ${CLI} library return ${ids.join(' ')}`, `To bring them back: ${CLI} library return ${ids.join(' ')}`), 2)))
  return held || changed || results.some((r) => r.errors.length) ? 1 : 0
}

/** R23: the manifest's profile, shown like `profile --dry-run`, applied only after a yes (`--yes` is not an answer). */
async function offerProfile(ctl: ContextController, manifest: ProjectManifest, flags: Flags, readPolicy: () => ContextPolicy): Promise<number> {
  const profile = projectProfile(manifest)
  if (!profile) return 0
  const preview = ctl.applyProfile(profile, AI, { simulate: true })
  if (stopContextChange({ enable: preview.enable, leave: preview.store }, readPolicy(), { pinHint: true })) return 1
  showChange(preview)
  if (flags.dryRun || (!preview.enable.length && !preview.store.length)) return 0
  say()
  if (!isYes(await ask(tx('  Aplicar o perfil do projeto? [s/N] ', "  Apply the project's profile? [y/N] ")))) {
    say(tx('  O perfil não foi aplicado.', '  The profile was not applied.'))
    return 0
  }
  // What applies is what was shown, as in `profile`.
  const now = ctl.applyProfile(profile, AI, { simulate: true })
  if (!sameChange([preview], [now])) return 1
  if (stopContextChange({ enable: now.enable, leave: now.store }, readPolicy(), { pinHint: true })) return 1
  const r = ctl.applyProfile(profile, AI, judged(now))
  showChange(r)
  say(c.dim(tx(`  Para voltar: ${CLI} profile --restore`, `  To go back: ${CLI} profile --restore`)))
  return r.errors.length ? 1 : 0
}

async function compare(file: string, folder: string, ctl: () => ContextController, catalog: Catalog, flags: Flags, os: OS, note: string): Promise<number> {
  const text = readManifest(file)
  const r = checkProjectManifest(text, asContextCatalog(catalog))
  // A commit other than the analyzed one is not a problem here: the plan shows it and installs the analyzed one (R21).
  const problems = r.problems.filter((p) => p.code !== 'otherCommit' && p.code !== 'unanalyzed')
  // The check keeps the manifest back on any problem, the commit ones included: read it again without them.
  const manifest = problems.length ? null : (r.manifest ?? parseProjectManifest(text, asContextCatalog(catalog)).manifest)
  if (problems.length || !manifest) {
    header(file)
    printProblems(problems)
    say()
    if (problems.some((p) => p.code === 'risk')) say(wrap(tx('Um item com selo risco nunca entra no plano, nem com --advanced. Nada foi instalado.', 'An item with the risk seal never goes into the plan, not even with --advanced. Nothing was installed.'), 2))
    else if (problems.length && problems.every((p) => p.code === 'missingFile')) say(wrap(tx(`Nada foi instalado. Para criar o arquivo com o que o ${AI_NAME[AI]} tem do catálogo: ${CLI} project --write`, `Nothing was installed. To create the file with what ${AI_NAME[AI]} has from the catalog: ${CLI} project --write`), 2))
    else say(tx(`  Nada foi instalado. Para conferir só o arquivo: ${CLI} project --check`, `  Nothing was installed. To check only the file: ${CLI} project --check`))
    return 1
  }
  const controller = ctl()
  const diff = controller.projectStatus(manifest)
  showLists(file, manifest, diff)
  let code = 0
  const policy = cliPolicy(folder)
  const { byId } = indexCatalog(withNewer(catalog))
  /** Read again after each question: the file may have changed while it was open. */
  const rules = (): ContextPolicy => ({ sources: cliPolicy(folder), byId })
  const index = indexCatalog(catalog)
  const tooNew = (catalog.newer ?? []).filter((m) => diff.missing.some((e) => e.id === m.id))
  if (tooNew.length) say()
  for (const m of tooNew) say(c.yellow(wrap('! ' + needsNewerText(m), 4)))
  const ids = diff.missing.map((e) => e.id).filter((id) => index.byId[id])
  if (ids.length) {
    const wanted = resolveDeps(ids, index.byId).ids
    const own = wanted.some((id) => isPrivate(index.byId[id]))
    // With the manager running, the window shows the plan and the person confirms there (R19).
    if (!own && stopBeforeManager(ids, index, policy)) return 1
    if (!own && !flags.yes && !flags.dryRun && (await askAgent(agentPaths(os), ids))) {
      say()
      say(c.green(tx('  ✓ Abri o plano do que falta no gerenciador: confirme na janela.', '  ✓ Opened the plan of what is missing in the manager: confirm it in the window.')) + c.dim(tx(' O terminal não instalou nada.', ' The terminal installed nothing.')))
      return 0
    }
    const plan = installPlan(ids, catalog, index, flags, { ai: AI, os, policy })
    if (plan.refused.length) {
      printRefused(plan.refused, index.byId)
      return 1
    }
    printPlan(plan, { catalogNote: note ? tx('Catálogo com ', 'Catalog with ') + note : undefined })
    showCommitNotes(diff.missing, catalog)
    const advanced = planAdvanced(plan, catalog, index)
    if (plan.items.some((it) => it.status !== 'skip')) {
      const run = await confirmAndRun(plan, advanced, flags)
      // Refused (--yes without --advanced) or not confirmed: nothing else is offered.
      if (!run.ran && !flags.dryRun) return run.code
      code = run.code
    } else {
      say()
      say(tx('  Nada para instalar neste sistema.', '  Nothing to install on this system.'))
    }
  }
  if (!flags.dryRun && diff.extra.length) code = Math.max(code, await offerStash(controller, diff, rules))
  code = Math.max(code, await offerProfile(controller, manifest, flags, rules))
  say()
  return code
}

export async function project(flags: Flags, o: ProjectOptions = {}): Promise<number> {
  if (flags.check && flags.write) throw new UsageError(tx('Use --check ou --write, não os dois.', 'Use --check or --write, not both.'))
  if (flags.check) {
    const other = (['yes', 'dryRun', 'advanced'] as const).find((k) => flags[k])
    if (other) throw new UsageError(tx(`A opção ${flagName(other)} não serve com --check: ele só confere o arquivo.`, `The ${flagName(other)} option does not work with --check: it only checks the file.`))
  }
  if (flags.write && flags.advanced) throw new UsageError(tx('A opção --advanced não serve com --write.', 'The --advanced option does not work with --write.'))
  if (flags.json && !flags.check) throw new UsageError(tx('A opção --json só serve com --check.', '--json only works with --check.'))
  const folder = o.folder ?? process.cwd()
  const file = join(folder, PROJECT_MANIFEST_FILE)
  let catalog: Catalog
  let note = ''
  if (o.catalog) catalog = o.catalog
  else {
    const res = await getCatalog(flags, flags.json ? (line) => console.error(line) : say)
    catalog = res.catalog
    note = catalogNote(res)
  }
  const ctl = () => (o.controller ?? openController)(catalog)
  if (flags.check) return check(file, catalog, o.policy ?? loadPolicy({ home: homedir(), root: USER_DIR, project: folder }), !!flags.json)
  if (flags.write) return write(file, ctl(), catalog, flags)
  return compare(file, folder, ctl, catalog, flags, o.os ?? currentOS(process.platform), note)
}

export const cmdProject = (flags: Flags) => project(flags)
