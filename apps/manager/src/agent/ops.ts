// Builds the steps of each action: install, update, enable, disable and remove.
import { join } from 'node:path'
import type { CatalogIndex, Step } from '@specialist-agent/core/types'
import { torchFor } from '@specialist-agent/core/hardware'
import { isBlockedItem } from '@specialist-agent/core/filters'
import { buildPlan, itemSteps, pipInstallCmd } from '@specialist-agent/core/plan'
import { checkoutSteps } from '@specialist-agent/core/pinning'
import { AgentFileError, installAgents, removeAgents, setAgents } from '@specialist-agent/core/node/agent-files'
import { isShallowRepository, readGitInfo } from '@specialist-agent/core/node/git-info'
import { hasPrereq } from '@specialist-agent/core/node/prereqs'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { refusalText } from '@specialist-agent/core/policy'
import { AI_LABEL, launchWords, readMcpAdd, type InstallAi } from '@specialist-agent/core/ai-recipe'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { SourceLeftError } from 'specialist-context'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import { type Entry, type Lang, type PC, type Plan, isOtherAi } from '../shared/types.ts'
import { bringBack, putAway } from './agent-entries.ts'
import { localize } from './catalog.ts'
import type { Claude, StepResult } from './claude.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { realPath } from './files.ts'
import type { Log, RunStep } from './jobs.ts'
import { releasedCommit } from './status.ts'
import { PRE_TX_EN, STEP_TX_EN, type Texts, texts } from './lang.ts'
import { readPolicy } from './policy.ts'
import { aiController, installDestinations, registerIn, removeConnectorOf, switchItem } from './other-ais.ts'
import type { RegistryStore } from './store.ts'

// Steps that ask for a password (sudo, Homebrew installer) do not run in a window: they become "copy and run in the terminal".
const NEEDS_TTY = /(^|[\s;&|(])sudo\s|Homebrew\/install/

/** Runs a change of the agent files; a refusal goes to the log and fails the step. */
const agentStep = (label: string, lang: Lang, change: (log: (text: string) => void) => void): RunStep => ({
  k: 'fn',
  label,
  run: (log) => {
    try {
      change(log)
      return { ok: true }
    } catch (err) {
      if (!(err instanceof AgentFileError)) throw err
      log('! ' + (lang === 'en' ? err.en : err.message))
      return { ok: false }
    }
  },
})

export function toJobStep(s: Step, extra: Partial<RunStep> = {}, lang: Lang = 'pt'): RunStep {
  switch (s.type) {
    case 'exec':
      return { k: 'exec', file: s.file, args: s.args, cwd: s.cwd, lenient: false, unlessExists: s.unlessExists, cloneOf: s.cloneOf, afterClone: s.afterClone, label: s.label, ...extra }
    case 'shell':
      return NEEDS_TTY.test(s.cmd) ? { k: 'copy', cmd: s.cmd, label: s.label, ...extra } : { k: 'shell', cmd: s.cmd, cwd: s.cwd, lenient: !!s.lenient, label: s.label, ...extra }
    case 'open':
      return { k: 'open', url: s.url, label: s.label, ...extra }
    case 'mkdir':
      return { k: 'mkdir', path: s.path, ...extra }
    case 'agents':
      return { ...agentStep(s.label, lang, () => void installAgents(s)), ...extra }
    case 'mcp':
      // Only an install plan for another AI has this step, and `installPlan` gives it its `run` (manage-cursor-and-codex.md R13).
      throw new Error(`The ${s.name} connector step for ${s.ai} has nothing to run.`)
    default:
      return { k: 'note', text: s.text, label: s.label, ...extra }
  }
}

export interface InstallPlan extends Omit<Plan, 'steps'> {
  steps: RunStep[]
}

interface OpsDeps {
  ctx: Ctx
  claude: Pick<Claude, 'updatePlugin' | 'setPlugin' | 'setMcp' | 'setSkill' | 'uninstallPlugin' | 'removeMcp'>
  exec: ExecLike
  /** true: system trash; text: where it ended up in the app's own folder; false: it did not go. */
  /** signal: the job was cancelled; the trash stops without moving the folder anywhere. */
  trash: (path: string, signal?: AbortSignal) => Promise<boolean | string>
  registry: Pick<RegistryStore, 'unmark'>
  /** The context controller of the other AIs, made again for each read (tests: with a fake home). */
  controller?: () => ContextController
}

export function createOps({ ctx, claude, exec, trash, registry, controller = () => aiController(ctx) }: OpsDeps) {
  const has = (c: string) => exec.has(c)
  const loc = (lang: Lang) => (m: CatalogItem) => localize(m, lang)

  /** The AIs the plan can install into now. */
  const destinations = (): InstallAi[] => {
    try {
      return installDestinations(controller())
    } catch {
      return ['claude']
    }
  }

  /**
   * A step of an item that goes into another AI: the connector is registered by the context controller, with the whole
   * launch line in the step the window shows; the closing note is information, not something left for the user to do.
   */
  function otherAiStep(s: Step, T: ReturnType<typeof texts>): RunStep {
    if (s.type === 'mcp') {
      const launch = launchWords(s.config).join(' ')
      return fn(T.register(s.name, AI_LABEL[s.ai], launch), (log) => registerIn(controller(), s, log, T))
    }
    if (s.type === 'msg') {
      return fn(s.text, (log) => {
        log(s.text)
        return { ok: true }
      })
    }
    return toJobStep(s)
  }

  /** A step for Claude Code. A connector that is already there stays as it is: `claude mcp add` would refuse the name. */
  function claudeStep(s: Step, T: ReturnType<typeof texts>, lang: Lang): RunStep {
    const name = s.type === 'shell' ? readMcpAdd(s.cmd)?.name : undefined
    if (!name || !controller().hasClaudeConnector(name)) return toJobStep(s, {}, lang)
    const text = T.registeredExists(name, AI_LABEL.claude)
    return fn(text, (log) => {
      log(text)
      return { ok: true }
    })
  }

  /** Plan to show before installing and the job steps. `ai`: where the skills and connectors go (R15). */
  function installPlan(ids: string[], cat: Catalog, index: CatalogIndex, { lang, pc, ai = 'claude' }: { lang: Lang; pc: PC | null; ai?: InstallAi }): InstallPlan {
    const T = texts(lang)
    // An invalid policy is never ignored: the plan comes empty, with its problems (core/team-policy.md R4, R14).
    const policy = readPolicy(ctx)
    const bad = policy.files.find((f) => !f.valid)
    const plan = buildPlan(bad ? [] : ids, cat, index, {
      os: ctx.os,
      pc,
      base: ctx.base,
      home: ctx.home,
      claudeDir: ctx.claudeDir,
      join,
      has,
      hasPrereq: (id) => hasPrereq(id, ctx.os),
      isRoot: typeof process.getuid === 'function' && process.getuid() === 0,
      tx: lang === 'en' ? STEP_TX_EN : undefined,
      prereqTx: lang === 'en' ? PRE_TX_EN : undefined,
      localize: (m) => localize(m as CatalogItem, lang),
      ai,
      policy: policy.sources,
    })
    const steps: RunStep[] = [{ k: 'mkdir', path: ctx.base }]
    for (const s of plan.prereqSteps) steps.push(toJobStep(s, { label: T.prep(s.label || ''), refreshPath: true }))
    // A blocked item never gets a step (security-phase-2 R13): the core plan already skips it, and the agent checks the
    // same core rule again, so no request (window, link or connector) runs it.
    const skipped = (it: (typeof plan.items)[number]) => it.status === 'skip' || isBlockedItem(it.m)
    for (const it of plan.items) {
      if (skipped(it)) continue
      steps.push({ k: 'header', itemId: it.m.id, label: it.m.name })
      it.steps.forEach((s) => steps.push(s.type === 'agents' ? { ...agentStep(s.label, lang, () => (bringBack(ctx, controller(), s.item), void installAgents(s))), itemId: it.m.id } : it.ai && it.ai !== 'claude' ? { ...otherAiStep(s, T), itemId: it.m.id } : { ...claudeStep(s, T, lang), itemId: it.m.id }))
    }
    return {
      steps,
      items: plan.items.map((it) => ({ id: it.m.id, name: it.m.name, status: skipped(it) ? 'skip' : it.status, reason: it.reason || null, why: it.why ? it.why.id : null, ai: it.ai })),
      prereqs: plan.prereqs.map((p) => ({ id: p.id, label: p.label, found: p.found })),
      warnings: plan.notices.map((n) => ({ k: n.k, ids: n.items.map((x) => x.m.id) })),
      torch: plan.torch,
      base: plan.base,
      ai,
      destinations: destinations(),
      ...(plan.refused.length ? { refused: plan.refused.map((r) => ({ id: r.id, name: index.byId[r.id] ? loc(lang)(index.byId[r.id] as CatalogItem).name : r.id, why: refusalText(r), via: r.via })) } : {}),
      ...(bad ? { policyProblem: { file: homeTilde(bad.file, ctx.home), problems: bad.problems.slice(0, 5) } } : {}),
    }
  }

  const fn = (label: string, run: RunStep['run'], extra: Partial<RunStep> = {}): RunStep => ({ k: 'fn', label, run, ...extra })
  const repoSteps = (m: CatalogItem, lang: Lang, torch: string) =>
    itemSteps(loc(lang)(m), { os: ctx.os, base: ctx.base, home: ctx.home, claudeDir: ctx.claudeDir, torch, seen: new Set(), has, join }).steps

  /** Says in the log, in the person's language, why a connector was left as it was. */
  function connectorDone(e: Entry, r: StepResult, log: Log, T: Texts): StepResult {
    if (r.why) log('! ' + { taken: T.connectorTaken(e.id), absent: T.changedSinceRead(e.name, AI_LABEL.claude), changed: T.changedSinceRead(e.name, AI_LABEL.claude), notRemoved: T.connectorNotRemoved(e.id), notAdded: T.connectorNotAdded(e.id), invalid: T.connectorInvalid(e.id) }[r.why])
    if (r.copy) log(T.connectorKept(r.copy))
    return r
  }

  function updateSteps(e: Entry, m: CatalogItem | null | undefined, { lang, pc }: { lang: Lang; pc: PC | null }): RunStep[] {
    // A blocked item gets no update either: curation often blocks a bad new release (security-phase-2 R13).
    // Neither does one of a newer app: without its item, the update would go past the analyzed commit (core/catalog-validate-download.md R26).
    if (isBlockedItem(m) || e.newer) return []
    const T = texts(lang)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    if (e.source === 'plugin') {
      return [
        header,
        fn(T.updating(e.name), async (log, _job, sha) => {
          const r = await claude.updatePlugin(e.id, log, sha, e.scope)
          if (r.needsApproval) return { approval: { ...r.needsApproval, text: T.approval } }
          return r
        }),
      ]
    }
    // An item with a released commit goes to it, never to HEAD: fetch that commit and check it out (R6, update-check.md R23).
    // A full clone fetches without `--depth`, so it stays full and keeps its history.
    const released = releasedCommit(e, m)
    // The others go to the remote HEAD, the commit update-check.md R4 compares with. On a branch, `pull --ff-only origin HEAD`.
    // On a detached HEAD (a folder that followed a released commit before) a pull has no branch to merge into, and in a
    // shallow clone the detached commit may sit below the shallow line, where git cannot see it is an ancestor: fetch the
    // remote HEAD and check it out, as the released commit does.
    const latest = (dir: string): RunStep[] => {
      const info = readGitInfo(dir)
      if (!info?.commit || info.branch) return [{ k: 'exec', file: 'git', args: ['-C', dir, 'pull', '--ff-only', 'origin', 'HEAD'], label: T.pull }]
      return [
        { k: 'exec', file: 'git', args: ['-C', dir, 'fetch', ...(isShallowRepository(dir) ? ['--depth', '1'] : []), 'origin', 'HEAD'], label: T.pull },
        { k: 'exec', file: 'git', args: ['-C', dir, 'checkout', '--detach', 'FETCH_HEAD'], label: T.checkoutLatest },
      ]
    }
    const getCode = (dir: string): RunStep[] =>
      released
        ? checkoutSteps(dir, released, { shallow: isShallowRepository(dir) }).map((s, n) => toJobStep(s, { label: n ? T.checkoutReleased(released.slice(0, 7)) : T.fetchReleased(released.slice(0, 7)) }))
        : latest(dir)
    if (e.source === 'skill') return [header, ...getCode(realPath(e.path || ''))]
    if (e.source === 'folder') {
      const steps = [header]
      if (e.remote) steps.push(...getCode(e.path || ''))
      if (m && m.i.t === 'agentfile') {
        const agents = m.i.agents || []
        steps.push(
          agentStep(T.copyAgents, lang, () => {
            // The ones a profile stashed get the new text too, and go back to the library.
            const ctl = controller()
            const stashed = bringBack(ctx, ctl, m.id)
            try {
              installAgents({ home: ctx.home, claudeDir: ctx.claudeDir, item: m.id, from: e.path || '', agents, keepDisabled: true })
            } finally {
              putAway(ctl, stashed)
            }
          }),
        )
      }
      if (m && m.i.t === 'pip') steps.push({ k: 'shell', cmd: pipInstallCmd(m.i.pkgs!, ctx.os, { upgrade: true }), cwd: e.path || undefined, label: T.deps })
      else if (m && m.i.t === 'repo') {
        repoSteps(m, lang, torchFor(ctx.os, pc))
          .filter((s) => s.type === 'shell' || (s.type === 'exec' && s.file !== 'git'))
          .forEach((s) => steps.push(toJobStep(s, { label: T.deps })))
      }
      return steps
    }
    if (e.source === 'program' && e.npm) return [header, { k: 'exec', file: 'npm', args: ['install', '-g', `${e.npm}@latest`], label: T.updating(e.name) }]
    if (e.source === 'program' && m) return [header, ...repoSteps(m, lang, torchFor(ctx.os, pc)).map((s) => toJobStep(s))]
    return []
  }

  function toggleSteps(e: Entry, on: boolean, { lang }: { lang: Lang }): RunStep[] {
    const T = texts(lang)
    const label = on ? T.enable(e.name) : T.disable(e.name)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    // Another AI's item goes to the context controller's library and back: nothing of Claude Code's is touched (R3).
    // A Claude Code item kept there by a profile comes back the same way (scan-installed.md R18), and so does an agent of the user.
    if (isOtherAi(e) || e.stored || e.source === 'agent') return [header, fn(label, (log) => switchItem(controller(), e, on, log, T))]
    if (e.source === 'plugin') return [header, fn(label, (log) => claude.setPlugin(e.id, on, log))]
    if (e.source === 'skill') {
      return [
        header,
        fn(label, async (log) => {
          try {
            const r = claude.setSkill(e.id, on)
            if (r.why === 'taken') log('! ' + T.skillTaken(e.id, r.out || ''))
            return r
          } catch (err) {
            // The folder went whole to the other side, but the source one stayed (in use): the step fails and says what to delete.
            if (!(err instanceof SourceLeftError)) throw err
            log('! ' + T.skillLeftBehind(err.source, err.target, err.cause))
            return { ok: false }
          }
        }),
      ]
    }
    if (e.source === 'mcp') return [header, fn(label, async (log) => connectorDone(e, await claude.setMcp(e.id, on, log, e.mark), log, T))]
    if (e.source === 'folder' && e.kind === 'agent' && e.itemId) return [header, agentStep(label, lang, () => (on && bringBack(ctx, controller(), e.itemId!), void setAgents(ctx, e.itemId!, on)))]
    return []
  }

  function removeSteps(e: Entry, { lang }: { lang: Lang }): RunStep[] {
    const T = texts(lang)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    const forget = fn(T.unmark, async () => {
      registry.unmark(e.itemId)
      return { ok: true }
    })
    const toTrash = fn(T.trash, async (log, _job, _answer, signal) => {
      const r = await trash(e.path || '', signal)
      // Outside the system trash (too big, disk without trash): the user would not find the folder nor get the space back.
      if (typeof r === 'string') log('! ' + T.keptInOwnTrash(r))
      return { ok: r !== false }
    })
    // registry.json holds what went into Claude Code, so another AI's removal leaves it as it is (R7).
    if (isOtherAi(e)) return e.source === 'mcp' ? [header, fn(T.remove(e.name), (log) => removeConnectorOf(controller(), e, log, T))] : e.source === 'skill' ? [header, toTrash] : []
    if (e.source === 'plugin') return [header, fn(T.remove(e.name), (log) => claude.uninstallPlugin(e.id, log)), forget]
    if (e.source === 'mcp') return [header, fn(T.remove(e.name), async (log) => connectorDone(e, await claude.removeMcp(e.id, { stored: e.enabled === false, mark: e.mark }, log), log, T)), forget]
    if (e.source === 'skill' || e.source === 'agent' || e.source === 'folder') {
      // An agent item: its agents leave Claude Code first; one the user edited stays (core/agents-in-catalog.md R4).
      const agents = e.source === 'folder' && e.kind === 'agent' && e.itemId ? [agentStep(T.remove(e.name), lang, (log) => (bringBack(ctx, controller(), e.itemId!), removeAgents(ctx, e.itemId!).kept.forEach((path) => log('! ' + T.agentKept(path)))))] : []
      return [header, ...agents, toTrash, forget]
    }
    if (e.source === 'program' && e.npm) return [header, { k: 'exec', file: 'npm', args: ['uninstall', '-g', e.npm], label: T.remove(e.name) }, forget]
    if (e.source === 'program') {
      const url = ctx.os === 'win' ? 'ms-settings:appsfeatures' : null
      const open: RunStep[] = url ? [{ k: 'open', url, label: T.uninstallApp(e.name), auto: true }] : []
      const note = ctx.os === 'win' ? T.uninstallApp(e.name) : ctx.os === 'mac' ? T.uninstallMac(e.name) : T.uninstallLinux(e.name)
      return [header, ...open, { k: 'note', text: note }, forget]
    }
    if (e.source === 'manual') return [header, forget]
    return []
  }

  return { destinations, installPlan, updateSteps, toggleSteps, removeSteps }
}
