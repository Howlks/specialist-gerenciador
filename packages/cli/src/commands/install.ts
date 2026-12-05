// specialist-agent install <targets> [--dry-run] [--yes] [--os win|mac|linux] [--ai claude|cursor|codex]
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AI_LABEL, type InstallAi } from '@specialist-agent/core/ai-recipe'
import { advancedItems, advancedPacksFor, indexCatalog, isAdvanced } from '@specialist-agent/core/catalog'
import { applyOverrides, currentOS, OS_NAMES, parseOS } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan, hasTorch } from '@specialist-agent/core/plan'
import { resolveDeps, resolveTargets, suggest } from '@specialist-agent/core/resolve'
import type { OS, PC } from '@specialist-agent/core/types'
import { UsageError, flagText, type Flags } from '../args.ts'
import { catalogNote, defaultBase, getCatalog } from '../context.ts'
import { openController, readAi } from '../context-controller.ts'
import { executePlan } from '../install/execute.ts'
import { printAdvanced, printPlan } from '../install/print.ts'
import { CLI, ask, c, fail, isYes, say, tilde, wrap } from '../ui.ts'

/** The computer for the plan: detected and/or given with --gpu, --vram and --ram. */
function readPC(flags: Flags, os: OS, needed: boolean): PC | null {
  const overrides = { gpu: flagText(flags, 'gpu'), vram: flagText(flags, 'vram'), ram: flagText(flags, 'ram') }
  if (!needed && overrides.gpu == null && overrides.vram == null && overrides.ram == null) return null
  const detected: PC = needed ? detectHardware({ os }) : { os, brand: '', vram: null, ram: null, name: '', source: '', approx: false, note: '' }
  return applyOverrides(detected, overrides)
}

/** When simulating another system, the installers that system usually has (Linux without Homebrew, with apt-get and sudo). */
const IN_PREVIEW: Record<OS, readonly string[]> = { win: ['winget'], mac: ['brew'], linux: ['apt-get', 'sudo'] }
export const hasInPreview = (os: OS) => (cmd: string) => IN_PREVIEW[os].includes(cmd)

export function reportUnknown(unknown: ReturnType<typeof resolveTargets>['unknown'], suggestFor: (t: string) => string[]) {
  for (const u of unknown) {
    if (u.kind === 'code') fail(`  O código ${u.target} não é válido. Confira se copiou ele inteiro.`)
    else if (u.fromCode) fail(`  O código tem "${u.target}", que não está neste catálogo. Rode com --update ou tire esse item.`)
    else {
      fail(`  Não achei "${u.target}" no catálogo.`)
      const tips = suggestFor(u.target)
      if (tips.length) say(`  Você quis dizer: ${tips.join(', ')}?`)
    }
  }
  say(`  Nada foi instalado. Veja os ids com: ${CLI} catalog`)
}

export async function cmdInstall(targets: string[], flags: Flags): Promise<number> {
  if (!targets.length) {
    fail('  Diga o que instalar.')
    say(`  Exemplos: ${CLI} install ollama   ·   ${CLI} install combo:canal`)
    return 1
  }
  const asked = readAi(flagText(flags, 'ai'))
  if (asked === 'all') throw new UsageError('O install vai para uma IA de cada vez: use --ai claude, cursor ou codex.')
  const ai: InstallAi = asked ?? 'claude'
  const res = await getCatalog(flags)
  const cat = res.catalog
  const index = indexCatalog(cat)
  const { ids, unknown, used } = resolveTargets(targets, index)
  if (unknown.length) {
    reportUnknown(unknown, (t) => suggest(t, cat))
    return 1
  }
  const here = currentOS(process.platform)
  const system = flagText(flags, 'os')
  const os = system ? parseOS(system) : here
  // --os is only for viewing the plan: even when equal to this system, without --dry-run it is refused (on every system).
  if (system && !flags.dryRun) throw new UsageError('--os só funciona junto com --dry-run (para ver o plano de outro sistema).')
  // Cursor and Codex count as present by their folder; with --os the plan is a simulation and does not check.
  if (ai !== 'claude' && !system) {
    const ctl = openController()
    if (!ctl.present().includes(ai)) {
      fail(`  O ${AI_LABEL[ai]} não está neste computador: não achei a pasta ${tilde(ctl.folder(ai))}.`)
      say('  Nada foi instalado. Abra o ' + AI_LABEL[ai] + ' uma vez e rode de novo.')
      return 1
    }
  }
  const preview = os !== here
  const list = resolveDeps(ids, index.byId).ids.map((id) => index.byId[id]!)
  const needsPC = !preview && list.some((m) => ((m.env.includes('app') || m.req.from) && (m.req.r || m.req.v || m.req.from)) || hasTorch(m))
  const pc = readPC(flags, os, needsPC)
  const base = defaultBase()
  const home = homedir()
  // Simulating another system there is no way to check what is already installed there: shows how it would install everything.
  const plan = buildPlan(
    ids,
    cat,
    index,
    preview
      ? { os, ai, pc, base, home, join, has: hasInPreview(os), hasPrereq: () => false }
      : {
          os,
          ai,
          pc,
          base,
          home,
          join,
          has: (cmd) => commandExists(cmd, os),
          hasPrereq: (id) => hasPrereq(id, os),
          isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
        },
  )
  printPlan(plan, { catalogNote: 'Catálogo com ' + catalogNote(res) + (preview ? `. Simulação para ${OS_NAMES[os]}: os pré-requisitos aparecem como se faltassem.` : '') })
  const active = plan.items.filter((it) => it.status !== 'skip')
  // Advanced use: the warning always appears before the question, and --yes alone is not enough to install.
  const advItems = advancedItems(
    active.map((it) => it.m.id),
    index.byId,
  )
  // Advanced-use packs: the ones requested by name and the ones that apply to the plan items (SA- code, single item).
  const requests = new Set(used.flatMap((u) => (u.kind === 'combo' && isAdvanced(u.pack) ? [u.pack.id] : [])))
  for (const p of advancedPacksFor(active.map((it) => it.m.id), cat.pacotes)) requests.add(p.id)
  const advPacks = cat.pacotes.filter((p) => requests.has(p.id))
  const advanced = advItems.length + advPacks.length > 0
  if (active.length) printAdvanced(advItems, advPacks)
  if (!active.length) {
    say()
    say(`  Nada para instalar no ${ai === 'claude' ? OS_NAMES[os] : `${AI_LABEL[ai]} (${OS_NAMES[os]})`}.`)
    return 0
  }
  if (flags.dryRun) {
    say()
    say(c.bold('  Simulação: nada foi instalado.') + c.dim(` Para instalar, rode sem --dry-run.`))
    return 0
  }
  if (flags.yes && advanced && !flags.advanced) {
    say()
    fail('  Nada foi instalado: o plano tem uso avançado.')
    say(wrap('Leia os avisos acima. Para instalar sem perguntar, rode de novo com --yes --advanced.', 2))
    return 1
  }
  if (!flags.yes) {
    say()
    if (!isYes(await ask(advanced ? '  Leu os avisos de uso avançado e quer instalar agora? [s/N] ' : '  Instalar agora? [s/N] '))) {
      say('  Cancelado. Nada foi instalado.')
      return 0
    }
  }
  const summary = executePlan(plan)
  return summary.failed.length ? 1 : 0
}
