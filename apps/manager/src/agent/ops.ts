// Builds the steps of each action: install, update, enable, disable and remove.
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { CatalogIndex, Step } from '@specialist-agent/core/types'
import { torchFor } from '@specialist-agent/core/hardware'
import { isBlockedItem } from '@specialist-agent/core/filters'
import { type PlanSandbox, buildPlan, itemSteps, pipInstallCmd } from '@specialist-agent/core/plan'
import { checkoutSteps, pinnedCommit, pinnedNpm } from '@specialist-agent/core/pinning'
import { AgentFileError, installAgents, removeAgents, setAgents } from '@specialist-agent/core/node/agent-files'
import { replacedOnDisk } from '@specialist-agent/core/node/folder-mark'
import { isShallowRepository, readGitInfo } from '@specialist-agent/core/node/git-info'
import { hasPrereq } from '@specialist-agent/core/node/prereqs'
import type { Removed } from '@specialist-agent/core/node/removals'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { connectorItems } from '@specialist-agent/core/connector-items'
import { type PluginOffer, offerRuns } from '@specialist-agent/core/node/plugin-offer'
import { refusalText } from '@specialist-agent/core/policy'
import { AI_LABEL, launchWords, readMcpAdd, type InstallAi } from '@specialist-agent/core/ai-recipe'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { SourceLeftError } from 'specialist-context'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import { afterUpdate, policyStops, updateStops } from '../shared/policy.ts'
import { type Entry, type Lang, type PC, type Plan, type StatusInfo, isOtherAi } from '../shared/types.ts'
import { bringBack, putAway } from './agent-entries.ts'
import { localize } from './catalog.ts'
import type { Claude, StepResult } from './claude.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { realPath } from './files.ts'
import type { Log, RunStep } from './jobs.ts'
import { fixedVersion, releasedCommit } from './status.ts'
import { PRE_TX_EN, STEP_TX_EN, type Texts, texts } from './lang.ts'
import { readPolicy } from './policy.ts'
import { aiController, installDestinations, markWith, registerIn, removeConnectorOf, switchItem } from './other-ais.ts'
import { removedEntry } from './removed.ts'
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
  claude: Pick<Claude, 'inventory' | 'updatePlugin' | 'setPlugin' | 'listMcp' | 'setMcp' | 'setSkill' | 'uninstallPlugin' | 'removeMcp'> & Partial<Pick<Claude, 'markOf'>>
  exec: ExecLike
  /** Where it ended up in the app's own trash; false: it did not go. */
  trash: (path: string) => Promise<string | false>
  registry: Pick<RegistryStore, 'get' | 'unmark'>
  /** Each thing that left, with what `remove --undo` needs to bring it back. */
  onRemoved?: (entry: Entry, removed: Removed) => void
  /** The catalog's items by id, for the policy. */
  items?: () => Record<string, CatalogItem>
  /** The context controller of the other AIs, made again for each read (tests: with a fake home). */
  controller?: () => ContextController
}

export function createOps({ ctx, claude, exec, trash, registry, onRemoved, items = () => ({}), controller = () => aiController(ctx) }: OpsDeps) {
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

  /** Plan to show before installing and the job steps. `ai`: where the skills and connectors go (R15). `sandbox`: the limits of the connectors. */
  function installPlan(ids: string[], cat: Catalog, index: CatalogIndex, { lang, pc, ai = 'claude', sandbox }: { lang: Lang; pc: PC | null; ai?: InstallAi; sandbox?: PlanSandbox }): InstallPlan {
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
      sandbox: sandbox && { ...sandbox, registered: (name) => controller().hasClaudeConnector(name) },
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

  const markOf = claude.markOf && markWith(claude.markOf)

  const fn = (label: string, run: RunStep['run'], extra: Partial<RunStep> = {}): RunStep => ({ k: 'fn', label, run, ...extra })
  const repoSteps = (m: CatalogItem, lang: Lang, torch: string) =>
    itemSteps(loc(lang)(m), { os: ctx.os, base: ctx.base, home: ctx.home, claudeDir: ctx.claudeDir, torch, seen: new Set(), has, join }).steps

  /** Says in the log, in the person's language, why a connector was left as it was. */
  function connectorDone(e: Entry, r: StepResult, log: Log, T: Texts): StepResult {
    if (r.why) log('! ' + { taken: T.connectorTaken(e.id), absent: T.changedSinceRead(e.name, AI_LABEL.claude), changed: T.changedSinceRead(e.name, AI_LABEL.claude), notRemoved: T.connectorNotRemoved(e.id), notAdded: T.connectorNotAdded(e.id), invalid: T.connectorInvalid(e.id) }[r.why])
    return r
  }

  interface UpdateOptions { lang: Lang; pc: PC | null; status?: StatusInfo | null }

  /** The steps of an update, judged again when its turn comes: the job may have waited in the queue. */
  function updateSteps(e: Entry, m: CatalogItem | null | undefined, o: UpdateOptions): RunStep[] {
    const steps = stepsToUpdate(e, m, o)
    const first = steps.findIndex((s) => s.k !== 'header')
    return steps.map((s, n) => (n === first ? { ...s, before: (log) => stillTheSame(e, m, o, log) } : s))
  }

  /** What the catalog makes an update install. A plugin's is its marketplace's, compared in its own step (`updatePlugin`). */
  const fromCatalog = (e: Entry, m: CatalogItem | null | undefined) => {
    const byRecipe = !!m && (e.source === 'folder' || (e.source === 'program' && !e.npm))
    return { version: fixedVersion(e, m), recipe: byRecipe ? [m.i, pinnedCommit(m)] : null, newer: !!m?.newer }
  }

  /** Whether an update may still go in as it was shown, by the disk, the policy and the catalog of this moment. The log says why not. */
  function stillTheSame(e: Entry, m: CatalogItem | null | undefined, { lang, status }: UpdateOptions, log: Log): boolean {
    const byId = items()
    const now = fromCatalog(e, byId[e.itemId || ''])
    const shown = status?.status === 'update' ? status : null
    // A skill or folder shown at a released commit that the catalog no longer has would go to the newest one, which nobody saw.
    const saw = !shown?.latest || (now.version ? [now.version, now.version.slice(0, 7)].includes(shown.latest) : !!shown.commit || (e.source !== 'skill' && e.source !== 'folder'))
    const other = !saw || !isDeepStrictEqual(now, fromCatalog(e, m))
    const why = replacedOnDisk(e)
      ? [texts(lang).replaced(e.name)]
      : [...updateStops(afterUpdate(e, status), byId, readPolicy(ctx)).map((r) => r[lang]), ...(e.source !== 'plugin' && other ? [texts(lang).updateChanged(e.name)] : [])]
    for (const w of why) log(`! ${w}\n`)
    return !why.length
  }

  /** `status`: the last check, what the window shows. With an update there, the steps go to that commit or version, not to one published since. */
  function stepsToUpdate(e: Entry, m: CatalogItem | null | undefined, { lang, pc, status }: UpdateOptions): RunStep[] {
    // A blocked item gets no update either: curation often blocks a bad new release (security-phase-2 R13).
    // One a plugin runs under another name counts too (R14).
    // Neither does one of a newer app: without its item, the update would go past the analyzed commit (core/catalog-validate-download.md R26).
    const byId = m ? { ...items(), [m.id]: m } : items()
    if (replacedOnDisk(e) && e.source !== 'mcp') return [{ k: 'header', key: e.key, label: e.name }, fn(texts(lang).updating(e.name), async (log) => (log('! ' + texts(lang).replaced(e.name)), { ok: false }))]
    if (e.newer || updateStops(afterUpdate(e, status), byId, { files: [], sources: [] }).length) return []
    const T = texts(lang)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    const shown = status?.status === 'update' ? status : null
    if (e.source === 'plugin') {
      return [
        header,
        fn(T.updating(e.name), async (log, _job, sha) => {
          const r = await claude.updatePlugin(e.id, log, sha, e.scope, shown, (offer) => offerStops(e, offer, lang))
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
    const commit = /^[0-9a-f]{40}$/.test(shown?.commit ?? '') ? shown!.commit! : null
    const latest = (dir: string): RunStep[] => {
      const info = readGitInfo(dir)
      if (commit && info?.commit && info.branch) {
        return [
          { k: 'exec', file: 'git', args: ['-C', dir, 'fetch', 'origin', 'HEAD'], label: T.pull },
          { k: 'exec', file: 'git', args: ['-C', dir, 'merge', '--ff-only', commit], label: T.checkoutLatest },
        ]
      }
      if (commit && info?.commit) return checkoutSteps(dir, commit, { shallow: isShallowRepository(dir) }).map((s, n) => toJobStep(s, { label: n ? T.checkoutLatest : T.pull }))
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
    // The version the catalog installs, then the one the window showed.
    if (e.source === 'program' && e.npm) return [header, { k: 'exec', file: 'npm', args: ['install', '-g', `${e.npm}@${pinnedNpm(m, e.npm) ?? (/^\d[\w.+-]*$/.test(shown?.latest ?? '') ? shown!.latest : 'latest')}`], label: T.updating(e.name) }]
    if (e.source === 'program' && m) return [header, ...repoSteps(m, lang, torchFor(ctx.os, pc)).map((s) => toJobStep(s))]
    return []
  }

  /** Why what a marketplace offers for a plugin may not come in: with nothing readable, a policy says no, and our review goes by what is installed. */
  function offerStops(e: Pick<Entry, 'itemId' | 'runs'>, offer: PluginOffer | null, lang: Lang): string[] {
    const byId = items()
    const runs = offer ? (offerRuns(offer, Object.values(byId)) ?? null) : null
    const policy = readPolicy(ctx)
    return updateStops({ catalogId: e.itemId, runs: runs ?? (policy.files.length ? null : e.runs) }, byId, policy).map((r) => r[lang])
  }

  /** Why the policy does not let an entry move, by what is on the disk at that moment: the job may have waited (core/team-policy.md R21). */
  function stopsNow(e: Entry, configs: readonly unknown[], on: boolean, lang: Lang): string[] {
    const byId = items()
    const ids = [...new Set([...(e.itemId ? [e.itemId] : []), ...configs.flatMap((c) => connectorItems(c, Object.values(byId), e.source === 'mcp' ? e.id : undefined))])]
    return policyStops(on ? { enable: ids } : { leave: ids }, byId, readPolicy(ctx)).map((r) => r[lang])
  }

  function toggleSteps(e: Entry, on: boolean, { lang }: { lang: Lang }): RunStep[] {
    const T = texts(lang)
    const label = on ? T.enable(e.name) : T.disable(e.name)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    // Another AI's item goes to the context controller's library and back: nothing of Claude Code's is touched (R3).
    // A Claude Code item kept there by a profile comes back the same way (scan-installed.md R18), and so does an agent of the user.
    if (isOtherAi(e) || e.stored || e.source === 'agent') return [header, fn(label, (log) => switchItem(controller(), e, on, log, T, (configs) => stopsNow(e, configs, on, lang), markOf))]
    if (e.source === 'plugin')
      return [
        header,
        fn(label, async (log) => {
          const why = on && e.path ? stopsNow(e, claude.inventory(e.path, e.id).configs, on, lang) : []
          for (const x of why) log('! ' + x)
          return why.length ? { ok: false } : claude.setPlugin(e.id, on, log)
        }),
      ]
    if (e.source === 'skill') {
      return [
        header,
        fn(label, async (log) => {
          try {
            const r = claude.setSkill(e.id, on, e.mark)
            if (r.why === 'taken') log('! ' + T.skillTaken(e.id, r.out || ''))
            if (r.why === 'changed') log('! ' + T.changedSinceRead(e.name, AI_LABEL.claude))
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
    if (e.source === 'mcp')
      return [
        header,
        fn(label, async (log) => {
          // The very one that was clicked: another of the same name may be beside it.
          const moving = claude.listMcp().find((s) => s.name === e.id && s.enabled !== on && (!e.mark || s.mark === e.mark))
          const why = stopsNow(e, moving ? [moving.config] : [], on, lang)
          for (const x of why) log('! ' + x)
          return why.length ? { ok: false } : connectorDone(e, await claude.setMcp(e.id, on, log, e.mark), log, T)
        }),
      ]
    if (e.source === 'folder' && e.kind === 'agent' && e.itemId) return [header, agentStep(label, lang, () => (on && bringBack(ctx, controller(), e.itemId!), void setAgents(ctx, e.itemId!, on)))]
    return []
  }

  function removeSteps(e: Entry, { lang }: { lang: Lang }): RunStep[] {
    const T = texts(lang)
    const header: RunStep = { k: 'header', key: e.key, label: e.name }
    /** Whether it is another one there now, which stays; the log says so. */
    const left = (log: Log) => {
      const other = replacedOnDisk(e)
      if (other) log('! ' + T.replaced(e.name))
      return other
    }
    /** The record of what left. Without it the copy is still there, and the log said where. */
    const keep = (removed: Removed | null, log: Log) => {
      try {
        if (removed) onRemoved?.(e, removed)
      } catch {
        log('! ' + T.removalNotRecorded)
      }
    }
    const takeOut = (log: Log) => {
      const removed = removeConnectorOf(controller(), e, log, T, markOf)
      keep(removed, log)
      return { ok: !!removed }
    }
    const unmark = (removed?: boolean) =>
      fn(T.unmark, async (log) => {
        const record = removed ? removedEntry(ctx, registry, e)() : null
        registry.unmark(e.itemId)
        keep(record, log)
        return { ok: true }
      })
    const forget = unmark()
    const toTrash = fn(T.trash, async (log) => {
      // Another one in the place of the clicked one stays (scan-installed.md R8).
      if (left(log)) return { ok: false }
      const record = removedEntry(ctx, registry, e)
      const where = await trash(e.path || '')
      if (where === false) return { ok: false }
      log(T.keptInOwnTrash(where))
      keep(record(where), log)
      return { ok: true }
    })
    // registry.json holds what went into Claude Code, so another AI's removal leaves it as it is (R7).
    if (isOtherAi(e)) return e.source === 'mcp' ? [header, fn(T.remove(e.name), takeOut)] : e.source === 'skill' ? [header, toTrash] : []
    if (e.source === 'plugin') {
      const out = async (log: Log) => {
        const record = removedEntry(ctx, registry, e)
        const r = await claude.uninstallPlugin(e.id, log)
        if (r.ok) keep(record(), log)
        return r
      }
      return [header, fn(T.remove(e.name), out), forget]
    }
    if (e.source === 'mcp') {
      const out = async (log: Log) => {
        const record = removedEntry(ctx, registry, e)
        const r = await claude.removeMcp(e.id, { stored: e.enabled === false, mark: e.mark }, log)
        if (r.ok && r.copy) {
          log(T.connectorRemoved(homeTilde(r.slot === undefined ? ctx.claudeJson : ctx.disabledMcp, ctx.home), r.copy))
          log(T.connectorSecret(r.copy))
          keep(record(r.copy, r.slot), log)
        }
        return connectorDone(e, r, log, T)
      }
      return [header, fn(T.remove(e.name), out), forget]
    }
    if (e.source === 'skill' || e.source === 'agent' || e.source === 'folder') {
      // An agent item: its agents leave Claude Code first; one the user edited stays (core/agents-in-catalog.md R4).
      const agents = e.source === 'folder' && e.kind === 'agent' && e.itemId ? [agentStep(T.remove(e.name), lang, (log) => left(log) || (bringBack(ctx, controller(), e.itemId!), removeAgents(ctx, e.itemId!).kept.forEach((path) => log('! ' + T.agentKept(path)))))] : []
      return [header, ...agents, toTrash, forget]
    }
    if (e.source === 'program' && e.npm) return [header, { k: 'exec', file: 'npm', args: ['uninstall', '-g', e.npm], label: T.remove(e.name) }, unmark(true)]
    if (e.source === 'program') {
      const url = ctx.os === 'win' ? 'ms-settings:appsfeatures' : null
      const open: RunStep[] = url ? [{ k: 'open', url, label: T.uninstallApp(e.name), auto: true }] : []
      const note = ctx.os === 'win' ? T.uninstallApp(e.name) : ctx.os === 'mac' ? T.uninstallMac(e.name) : T.uninstallLinux(e.name)
      return [header, ...open, { k: 'note', text: note }, forget]
    }
    if (e.source === 'manual') return [header, unmark(true)]
    return []
  }

  return { destinations, installPlan, updateSteps, toggleSteps, removeSteps, offerStops }
}
