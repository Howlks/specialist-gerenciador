// specialist-agent project: the specialist.json of the open project against Claude Code. It shows what is missing,
// extra and at another commit, installs the missing items after a yes (or opens their plan in the manager), and offers
// to stash the extra items and to apply the manifest's profile. --check reads only the file, for CI; --write builds the
// file from what Claude Code has. The manifest's format, checks and comparison are specialist-context's.
import { join } from 'node:path'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { contextCatalog } from '@specialist-agent/core/context-catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { pinMatch, type ContextController } from '@specialist-agent/core/node/context-controller'
import type { Catalog, OS } from '@specialist-agent/core/types'
import {
  AI_NAME,
  PROJECT_MANIFEST_FILE,
  analyzedCommit,
  checkProjectManifest,
  parseProjectManifest,
  projectManifestText,
  projectProfile,
  readTextStrict,
  writeText,
  type Catalog as ContextCatalog,
  type ProjectDiff,
  type ProjectEntry,
  type ProjectManifest,
  type ProjectProblem,
} from 'specialist-context'
import { UsageError, flagName, type Flags } from '../args.ts'
import { askAgent } from '../agent/open.ts'
import { agentPaths } from '../agent/paths.ts'
import { catalogNote, getCatalog } from '../context.ts'
import { openController } from '../context-controller.ts'
import { printPlan } from '../install/print.ts'
import { CLI, ask, c, fail, isYes, say, tilde, wrap } from '../ui.ts'
import { confirmAndRun, installPlan, planAdvanced } from './install.ts'
import { showChange } from './library.ts'

/** The manifest is compared with Claude Code: almost every catalog command installs into it. */
const AI = 'claude' as const

const short = (commit: string) => commit.slice(0, 7)
const asContextCatalog = (catalog: Catalog): ContextCatalog | null | undefined => contextCatalog(catalog)

export interface ProjectOptions {
  /** The project folder (the current one by default). */
  folder?: string
  /** The catalog already loaded; without it, the terminal's (downloaded first with --update). */
  catalog?: Catalog
  /** The controller for the catalog (the home folder's by default). */
  controller?: (catalog: Catalog) => ContextController
  os?: OS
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

/** --check: only the file and the catalog, without reading the machine. Exit 1 with any problem. */
function check(file: string, catalog: Catalog): number {
  const r = checkProjectManifest(readManifest(file), asContextCatalog(catalog))
  header(file)
  printProblems(r.problems)
  for (const w of r.warnings) say(c.yellow(wrap('! ' + w.message, 4)))
  say()
  if (r.problems.length) {
    fail(`  ${r.problems.length === 1 ? '1 problema' : `${r.problems.length} problemas`} no ${PROJECT_MANIFEST_FILE}.`)
    return 1
  }
  const n = r.manifest?.items.length ?? 0
  say(c.green(`  ✓ O ${PROJECT_MANIFEST_FILE} está certo: ${n === 1 ? '1 item' : `${n} itens`}.`))
  return 0
}

/** The file's text without a leading BOM and with LF line endings, as projectManifestText writes it. */
const plainText = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s).replace(/\r\n/g, '\n')
const sameText = (previous: string, text: string) => plainText(previous) === text

/** --write: the file from the Claude Code items linked to the catalog, keeping `perfil` and `orcamento`. */
async function write(file: string, ctl: ContextController, flags: Flags): Promise<number> {
  const previous = readManifest(file)
  const { entries, leftOut } = ctl.projectEntries()
  let text: string
  try {
    text = projectManifestText(entries, previous)
  } catch (err) {
    header(file)
    fail(wrap(err instanceof Error ? err.message : String(err), 2))
    say('  Nada foi gravado.')
    return 1
  }
  header(file, previous === null ? c.dim('  (novo)') : '')
  say()
  for (const line of text.trimEnd().split(/\r?\n/)) say('    ' + line)
  if (leftOut.length) {
    say()
    say(c.yellow(wrap(`Ficaram de fora porque não consegui ler o commit instalado (${leftOut.length}): ${leftOut.join(', ')}`, 2)))
  }
  say()
  if (previous !== null && sameText(previous, text)) {
    say(c.dim('  O arquivo já está assim. Nada mudou.'))
    return 0
  }
  if (flags.dryRun) {
    say(c.bold('  Simulação: nada foi gravado.') + c.dim(' Para gravar, rode sem --dry-run.'))
    return 0
  }
  if (!flags.yes && !isYes(await ask(`  Gravar o ${PROJECT_MANIFEST_FILE}? [s/N] `))) {
    say('  Cancelado. Nada foi gravado.')
    return 0
  }
  // A file checked out with CRLF (core.autocrlf on Windows) keeps its line endings.
  writeText(file, previous !== null && previous.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text, { expected: previous })
  say(c.green(`  ✓ Gravei ${tilde(file)}.`))
  return 0
}

const itemsText = (n: number) => (n === 1 ? '1 item' : `${n} itens`)

function showLists(file: string, manifest: ProjectManifest, diff: ProjectDiff): void {
  header(file, c.dim(` · ${itemsText(manifest.items.length)} · comparado com o ${AI_NAME[AI]}`))
  const { missing, extra, otherCommit, unknownCommit, unlinked } = diff
  if (missing.length) say(wrap(`${c.bold(`Faltam (${missing.length})`)}: ${missing.map((e) => e.id).join(', ')}`, 4))
  if (extra.length) say(wrap(`${c.bold(`Sobram (${extra.length})`)}: ${extra.map((e) => e.id).join(', ')}`, 4))
  if (otherCommit.length) {
    say(`    ${c.bold(`Em outro commit (${otherCommit.length})`)}`)
    for (const o of otherCommit) say(`      ${o.id}: o manifesto pede ${short(o.wanted)}, instalado ${short(o.installed)}`)
    say(c.dim(wrap('O terminal não atualiza itens: atualize pelo gerenciador.', 6)))
  }
  if (unknownCommit.length) say(c.yellow(wrap(`Não consegui ler o commit instalado de: ${unknownCommit.join(', ')}`, 4)))
  if (!missing.length && !extra.length && !otherCommit.length && !unknownCommit.length) say(c.green(`    ✓ O ${AI_NAME[AI]} já tem o que o ${PROJECT_MANIFEST_FILE} pede.`))
  if (unlinked) say(c.dim(wrap(`${itemsText(unlinked)} do ${AI_NAME[AI]} sem ligação com o catálogo: ${unlinked === 1 ? 'fica como está' : 'ficam como estão'}.`, 4)))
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
  say(c.dim(wrap('O commit do manifesto nunca é instalado: entra o que o catálogo analisou.', 4)))
}

/**
 * R22: offers to stash the extra items in the library. `--yes` is not an answer. Never removes anything. An explicit
 * store moves a pinned item too, so the pinned ones are left out here.
 */
async function offerStash(ctl: ContextController, diff: ProjectDiff): Promise<number> {
  const pinned = pinMatch(ctl.profilesConfig().pinned)
  const stash = diff.extra.flatMap((e) => e.items).filter((i) => i.manageable && i.enabled && !i.inLibrary && !i.hasHooks && !pinned(i))
  if (!stash.length) return 0
  const ids = stash.map((i) => i.id)
  say()
  say(wrap('Os itens que sobram podem ir para a biblioteca: deixam de carregar em toda conversa e nada é apagado.', 2))
  say(wrap(`Itens: ${stash.map((i) => i.name).join(', ')}`, 4))
  if (!isYes(await ask('  Guardar esses itens na biblioteca? [s/N] '))) {
    say('  Nada foi guardado.')
    return 0
  }
  const results = ctl.store(ids, { ai: AI })
  results.forEach(showChange)
  say(c.dim(wrap(`Para trazer de volta: ${CLI} library return ${ids.join(' ')}`, 2)))
  return results.some((r) => r.errors.length) ? 1 : 0
}

/** R23: the manifest's profile, shown like `profile --dry-run`, applied only after a yes (`--yes` is not an answer). */
async function offerProfile(ctl: ContextController, manifest: ProjectManifest, flags: Flags): Promise<number> {
  const profile = projectProfile(manifest)
  if (!profile) return 0
  const preview = ctl.applyProfile(profile, AI, { simulate: true })
  showChange(preview)
  if (flags.dryRun || (!preview.enable.length && !preview.store.length)) return 0
  say()
  if (!isYes(await ask('  Aplicar o perfil do projeto? [s/N] '))) {
    say('  O perfil não foi aplicado.')
    return 0
  }
  const r = ctl.applyProfile(profile, AI)
  showChange(r)
  say(c.dim(`  Para voltar: ${CLI} profile --restore`))
  return r.errors.length ? 1 : 0
}

async function compare(file: string, ctl: () => ContextController, catalog: Catalog, flags: Flags, os: OS, note: string): Promise<number> {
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
    if (problems.some((p) => p.code === 'risk')) say(wrap('Um item com selo risco nunca entra no plano, nem com --advanced. Nada foi instalado.', 2))
    else if (problems.length && problems.every((p) => p.code === 'missingFile')) say(wrap(`Nada foi instalado. Para criar o arquivo com o que o ${AI_NAME[AI]} tem do catálogo: ${CLI} project --write`, 2))
    else say(`  Nada foi instalado. Para conferir só o arquivo: ${CLI} project --check`)
    return 1
  }
  const controller = ctl()
  const diff = controller.projectStatus(manifest)
  showLists(file, manifest, diff)
  let code = 0
  if (diff.missing.length) {
    const ids = diff.missing.map((e) => e.id)
    // With the manager running, the window shows the plan and the person confirms there (R19).
    if (!flags.yes && !flags.dryRun && (await askAgent(agentPaths(os), ids))) {
      say()
      say(c.green('  ✓ Abri o plano do que falta no gerenciador: confirme na janela.') + c.dim(' O terminal não instalou nada.'))
      return 0
    }
    const index = indexCatalog(catalog)
    const plan = installPlan(ids, catalog, index, flags, { ai: AI, os })
    printPlan(plan, { catalogNote: note ? 'Catálogo com ' + note : undefined })
    showCommitNotes(diff.missing, catalog)
    const advanced = planAdvanced(plan, catalog, index)
    if (plan.items.some((it) => it.status !== 'skip')) {
      const run = await confirmAndRun(plan, advanced, flags)
      // Refused (--yes without --advanced) or not confirmed: nothing else is offered.
      if (!run.ran && !flags.dryRun) return run.code
      code = run.code
    } else {
      say()
      say('  Nada para instalar neste sistema.')
    }
  }
  if (!flags.dryRun && diff.extra.length) code = Math.max(code, await offerStash(controller, diff))
  code = Math.max(code, await offerProfile(controller, manifest, flags))
  say()
  return code
}

export async function project(flags: Flags, o: ProjectOptions = {}): Promise<number> {
  if (flags.check && flags.write) throw new UsageError('Use --check ou --write, não os dois.')
  if (flags.check) {
    const other = (['yes', 'dryRun', 'advanced'] as const).find((k) => flags[k])
    if (other) throw new UsageError(`A opção ${flagName(other)} não serve com --check: ele só confere o arquivo.`)
  }
  if (flags.write && flags.advanced) throw new UsageError('A opção --advanced não serve com --write.')
  const file = join(o.folder ?? process.cwd(), PROJECT_MANIFEST_FILE)
  let catalog: Catalog
  let note = ''
  if (o.catalog) catalog = o.catalog
  else {
    const res = await getCatalog(flags)
    catalog = res.catalog
    note = catalogNote(res)
  }
  const ctl = () => (o.controller ?? openController)(catalog)
  if (flags.check) return check(file, catalog)
  if (flags.write) return write(file, ctl(), flags)
  return compare(file, ctl, catalog, flags, o.os ?? currentOS(process.platform), note)
}

export const cmdProject = (flags: Flags) => project(flags)
