// specialist-agent install <targets> [--dry-run] [--yes] [--os win|mac|linux] [--ai <ai>]
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AI_LABEL, type InstallAi } from '@specialist-agent/core/ai-recipe'
import { advancedItems, advancedPacksFor, indexCatalog, isAdvanced } from '@specialist-agent/core/catalog'
import { applyOverrides, currentOS, OS_NAMES, parseOS } from '@specialist-agent/core/hardware'
import { lookedFor } from '@specialist-agent/core/node/context-controller'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan, hasTorch, type Plan, type PlanSandbox } from '@specialist-agent/core/plan'
import type { PolicySource } from '@specialist-agent/core/policy'
import { resolveDeps, resolveTargets, suggest } from '@specialist-agent/core/resolve'
import type { Catalog, CatalogItem, OS, PC } from '@specialist-agent/core/types'
import { UsageError, flagName, flagText, type Flags } from '../args.ts'
import { catalogNote, claudeDir, defaultBase, getCatalog, needsNewerText, packageVersion } from '../context.ts'
import { aiValues, claudeHas, openController, readAi } from '../context-controller.ts'
import { executePlan } from '../install/execute.ts'
import { cliPolicy, printRefused } from '../policy.ts'
import { printAdvanced, printPlan } from '../install/print.ts'
import { readLimits } from '../sandbox/limits.ts'
import { sandboxReady } from '../sandbox/ready.ts'
import { CLI, ask, c, fail, isYes, noTerminalText, nobodyAnswered, say, tilde, wrap } from '../ui.ts'
import { langOf, say as tx } from '../lang.ts'

type CatalogIndex = ReturnType<typeof indexCatalog>

/** The computer for the plan: detected and/or given with --gpu, --vram and --ram. */
function readPC(flags: Flags, os: OS, needed: boolean): PC | null {
  const overrides = { gpu: flagText(flags, 'gpu'), vram: flagText(flags, 'vram'), ram: flagText(flags, 'ram') }
  if (!needed && overrides.gpu == null && overrides.vram == null && overrides.ram == null) return null
  const detected: PC = needed ? detectHardware({ os }) : { os, brand: '', vram: null, ram: null, name: '', source: '', approx: false, note: '' }
  return applyOverrides(detected, overrides, langOf())
}

/** When simulating another system, the installers that system usually has (Linux without Homebrew, with apt-get and sudo). */
const IN_PREVIEW: Record<OS, readonly string[]> = { win: ['winget'], mac: ['brew'], linux: ['apt-get', 'sudo'] }
export const hasInPreview = (os: OS) => (cmd: string) => IN_PREVIEW[os].includes(cmd)

/**
 * `--sandbox` and its lists (`core/sandboxed-connector.md` R14, R16). The version of the launcher is this program's: the
 * registered line keeps starting the same one.
 */
async function readSandbox(flags: Flags, ai: InstallAi, os: OS, preview: boolean): Promise<{ sandbox: PlanSandbox | null; note: string | null }> {
  if (!flags.sandbox) {
    const loose = (['network', 'folder', 'env'] as const).find((k) => flags[k] !== undefined)
    if (loose) throw new UsageError(tx(`A opção ${flagName(loose)} só funciona junto com --sandbox.`, `The ${flagName(loose)} option only works with --sandbox.`))
    return { sandbox: null, note: null }
  }
  if (ai !== 'claude') throw new UsageError(tx(`--sandbox só cobre o Claude Code: tire o --ai ${ai}.`, `--sandbox only covers Claude Code: remove --ai ${ai}.`))
  const limits = readLimits(flags)
  const ready = preview && os === 'linux' ? null : await sandboxReady(preview ? (os === 'win' ? 'win32' : 'darwin') : process.platform)
  const version = packageVersion()
  return {
    sandbox: { limits, can: ready && ready.ok, launcher: version === '0.0.0' ? CLI : `${CLI}@${version}`, ...(preview ? {} : { registered: claudeHas }) },
    note: !ready ? tx('Não conferi se este sistema isola: é uma simulação.', 'Did not check whether this system has a sandbox: this is a simulation.') : ready.ok ? null : tx('Sem isolamento: ', 'No sandbox: ') + ready.why,
  }
}

/** `newer`: the items only a newer app installs (core/catalog-validate-download.md R27). */
export function reportUnknown(unknown: ReturnType<typeof resolveTargets>['unknown'], suggestFor: (t: string) => string[], newer: readonly CatalogItem[] = []) {
  for (const u of unknown) {
    const known = newer.find((m) => m.id === u.target.toLowerCase())
    if (known) {
      fail('  ' + needsNewerText(known))
      continue
    }
    if (u.kind === 'code') fail(tx(`  O código ${u.target} não é válido. Confira se copiou ele inteiro.`, `  The code ${u.target} is not valid. Check that you copied all of it.`))
    else if (u.fromCode) fail(tx(`  O código tem "${u.target}", que não está neste catálogo. Rode com --update ou tire esse item.`, `  The code has "${u.target}", which is not in this catalog. Run with --update or remove this item.`))
    else {
      fail(tx(`  Não achei "${u.target}" no catálogo.`, `  Could not find "${u.target}" in the catalog.`))
      const tips = suggestFor(u.target)
      if (tips.length) say(tx(`  Você quis dizer: ${tips.join(', ')}?`, `  Did you mean: ${tips.join(', ')}?`))
    }
  }
  say(tx(`  Nada foi instalado. Veja os ids com: ${CLI} catalog`, `  Nothing was installed. See the ids with: ${CLI} catalog`))
}

export async function cmdInstall(targets: string[], flags: Flags): Promise<number> {
  if (!targets.length) {
    fail(tx('  Diga o que instalar.', '  Say what to install.'))
    say(tx(`  Exemplos: ${CLI} install ollama   ·   ${CLI} install combo:canal`, `  Examples: ${CLI} install ollama   ·   ${CLI} install combo:canal`))
    return 1
  }
  const asked = readAi(flagText(flags, 'ai'))
  if (asked === 'all') throw new UsageError(tx(`O install vai para uma IA de cada vez: use --ai ${aiValues({ all: false })}.`, `install goes to one AI at a time: use --ai ${aiValues({ all: false })}.`))
  const ai: InstallAi = asked ?? 'claude'
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  const { ids, unknown, used } = resolveTargets(targets, index)
  if (unknown.length) {
    reportUnknown(unknown, (t) => suggest(t, cat), cat.newer)
    return 1
  }
  const here = currentOS(process.platform)
  const system = flagText(flags, 'os')
  const os = system ? parseOS(system, langOf()) : here
  // --os is only for viewing the plan: even when equal to this system, without --dry-run it is refused (on every system).
  if (system && !flags.dryRun) throw new UsageError(tx('--os só funciona junto com --dry-run (para ver o plano de outro sistema).', '--os only works with --dry-run (to see the plan for another system).'))
  // The other AIs count as present by their folder; with --os the plan is a simulation and does not check.
  if (ai !== 'claude' && !system) {
    const ctl = openController()
    if (!ctl.present().includes(ai)) {
      const why = lookedFor(ai, ctl.folder(ai), tilde(ctl.folder(ai)))
      fail(tx(`  O ${AI_LABEL[ai]} não está neste computador: ${why.pt}.`, `  ${AI_LABEL[ai]} is not on this computer: ${why.en}.`))
      say(tx('  Nada foi instalado. Abra o ', '  Nothing was installed. Open ') + AI_LABEL[ai] + tx(' uma vez e rode de novo.', ' once and run again.'))
      return 1
    }
  }
  const preview = os !== here
  const { sandbox, note } = await readSandbox(flags, ai, os, preview)
  const plan = installPlan(ids, cat, index, flags, { ai, os, preview, sandbox })
  if (plan.refused.length) {
    printRefused(plan.refused, index.byId)
    return 1
  }
  printPlan(plan, { sandbox: sandbox && { note }, catalogNote: tx('Catálogo com ', 'Catalog with ') + catalogNote(res) + (preview ? tx(`. Simulação para ${OS_NAMES[os]}: os pré-requisitos aparecem como se faltassem.`, `. Simulation for ${OS_NAMES[os]}: the prerequisites show as if they were missing.`) : '') })
  // Advanced-use packs requested by name (a combo); the ones that apply to the plan items come in planAdvanced.
  const requested = used.flatMap((u) => (u.kind === 'combo' && isAdvanced(u.pack) ? [u.pack.id] : []))
  const advanced = planAdvanced(plan, cat, index, requested)
  if (!plan.items.some((it) => it.status !== 'skip')) {
    say()
    say(tx(`  Nada para instalar no ${ai === 'claude' ? OS_NAMES[os] : `${AI_LABEL[ai]} (${OS_NAMES[os]})`}.`, `  Nothing to install on ${ai === 'claude' ? OS_NAMES[os] : `${AI_LABEL[ai]} (${OS_NAMES[os]})`}.`))
    return 0
  }
  return (await confirmAndRun(plan, advanced, flags)).code
}

/** The plan of `install <ids>` (with their dependencies) for one AI. With `preview`, as on another system. */
export function installPlan(ids: readonly string[], cat: Catalog, index: CatalogIndex, flags: Flags, { ai, os, preview = false, policy = cliPolicy(), sandbox = null }: { ai: InstallAi; os: OS; preview?: boolean; policy?: readonly PolicySource[]; sandbox?: PlanSandbox | null }): Plan {
  const list = resolveDeps([...ids], index.byId).ids.map((id) => index.byId[id]!)
  const needsPC = !preview && list.some((m) => ((m.env.includes('app') || m.req.from) && (m.req.r || m.req.v || m.req.from)) || hasTorch(m))
  const pc = readPC(flags, os, needsPC)
  const base = defaultBase()
  const home = homedir()
  // Simulating another system there is no way to check what is already installed there: shows how it would install everything.
  return buildPlan(
    [...ids],
    cat,
    index,
    preview
      ? { sandbox, os, ai, pc, base, home, claudeDir: claudeDir(home), join, lang: langOf(), has: hasInPreview(os), hasPrereq: () => false, policy }
      : {
          policy,
          sandbox,
          os,
          ai,
          pc,
          base,
          home,
          claudeDir: claudeDir(home),
          join,
          lang: langOf(),
          has: (cmd) => commandExists(cmd, os),
          hasPrereq: (id) => hasPrereq(id, os),
          isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
        },
  )
}

/**
 * Advanced use of the plan: prints the warning of each flagged item and pack (before any question) and says whether
 * there is one. The packs are the `requested` ones and the ones that apply to the plan items (SA- code, single item).
 */
export function planAdvanced(plan: Plan, cat: Catalog, index: CatalogIndex, requested: readonly string[] = []): boolean {
  const active = plan.items.filter((it) => it.status !== 'skip').map((it) => it.m.id)
  if (!active.length) return false
  const items = advancedItems(active, index.byId)
  const packs = new Set(requested)
  for (const p of advancedPacksFor(active, cat.packs)) packs.add(p.id)
  const advPacks = cat.packs.filter((p) => packs.has(p.id))
  printAdvanced(items, advPacks)
  return items.length + advPacks.length > 0
}

/**
 * After the printed plan: --dry-run stops; --yes without --advanced refuses an advanced-use plan; without --yes it asks.
 * Only a yes (or --yes) runs the plan. `code` is the exit code: 1 when refused or when a step failed; `ran` says whether it ran.
 */
export async function confirmAndRun(plan: Plan, advanced: boolean, flags: Flags): Promise<{ code: number; ran: boolean }> {
  if (flags.dryRun) {
    say()
    say(c.bold(tx('  Simulação: nada foi instalado.', '  Simulation: nothing was installed.')) + c.dim(tx(` Para instalar, rode sem --dry-run.`, ' To install, run without --dry-run.')))
    return { code: 0, ran: false }
  }
  // Advanced use: the warning always appears before the question, and --yes alone is not enough to install.
  if (flags.yes && advanced && !flags.advanced) {
    say()
    fail(tx('  Nada foi instalado: o plano tem uso avançado.', '  Nothing was installed: the plan has advanced use.'))
    say(wrap(tx('Leia os avisos acima. Para instalar sem perguntar, rode de novo com --yes --advanced.', 'Read the warnings above. To install without asking, run again with --yes --advanced.'), 2))
    return { code: 1, ran: false }
  }
  if (!flags.yes) {
    say()
    const answer = await ask(advanced ? tx('  Leu os avisos de uso avançado e quer instalar agora? [s/N] ', '  Did you read the advanced use warnings and want to install now? [y/N] ') : tx('  Instalar agora? [s/N] ', '  Install now? [y/N] '))
    if (nobodyAnswered(answer)) {
      fail('  ' + noTerminalText(tx('Nada foi instalado.', 'Nothing was installed.')))
      return { code: 1, ran: false }
    }
    if (!isYes(answer)) {
      say(tx('  Cancelado. Nada foi instalado.', '  Canceled. Nothing was installed.'))
      return { code: 0, ran: false }
    }
  }
  const summary = executePlan(plan)
  return { code: summary.failed.length ? 1 : 0, ran: true }
}
