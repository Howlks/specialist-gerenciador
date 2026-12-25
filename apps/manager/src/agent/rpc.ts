// What the window can ask the agent. The names and types come from shared/api.ts.
// The arguments arrive over the local network, so each one is checked before use.
import { AsyncLocalStorage } from 'node:async_hooks'
import { planHasAdvanced } from '@specialist-agent/core/catalog'
import { isBlockedItem } from '@specialist-agent/core/filters'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { NO_LIMITS_OPEN } from '@specialist-agent/core/sandbox'
import { AI_LABEL, INSTALL_AIS, type InstallAi } from '@specialist-agent/core/ai-recipe'
import { decodeCode, isSetupCode } from '@specialist-agent/core/codes'
import type { SaCalls } from '../shared/api.ts'
import { entryName } from '../shared/catalog.ts'
import { type BootData, type Entry, type GitSent, type Lang, type OpenTarget, type PlanRule, type ProfileRequest, type RequestAction, type RequestOrigin, type Settings, isOtherAi } from '../shared/types.ts'
import type { Account } from './account/account.ts'
import { type DriveBackup, createDriveBackup } from './account/backup.ts'
import type { SelfUpdate } from './update.ts'
import type { FetchLike } from './catalog.ts'
import type { Controller } from './controller.ts'
import { type Ctx, createEnv } from './env.ts'
import { canWriteIn, inOperation } from './files.ts'
import { type Hooks, createHooks } from './hooks.ts'
import { type GitHubCountsSource, createGitHubCounts } from './github-counts.ts'
import { openSessions } from '@specialist-agent/core/node/open-sessions'
import { type AgentPolicy, type PolicyChange, PolicyRefused, createPolicy } from './policy.ts'
import { afterUpdate, policyStops } from '../shared/policy.ts'
import { type Profiles, createProfiles, readAiName, readDraft, readIds, readProfileRequest } from './profiles.ts'
import { PRODUCT_REPO, readGithubCounts } from '@specialist-agent/core/github-repo'
import { type ReleaseReader, createReleaseReader } from './release-diff.ts'
import { type SecurityReports, createSecurityReports } from './security-report.ts'
import { createSkillMaker, readSkillAnswers, readSkillTo } from './skill-create.ts'
import { texts } from './lang.ts'
import { type Rules, createRules, readRuleRequest } from './rules.ts'
import { planRuleGoes, withRules } from '../shared/rule-plan.ts'
import { createAnalysis } from './analysis.ts'
import { createGitBackup } from './git-backup.ts'
import { checkLimits } from '@specialist-agent/core/node/sandbox'
import { type Ready, protectedPaths, sandboxReady } from '@specialist-agent/core/node/sandbox-ready'
import { connectorsOf, readLimitLists } from '../shared/limits.ts'
import type { RunTool } from './tools.ts'
import type { CallContext } from './server.ts'
import type { System } from './system.ts'
import { type RegistryStore, type SettingsStore, onlyValidSettings } from './store.ts'
import { unsavedWarning, whatsNew, rollbackSteps } from './versions.ts'

interface RpcDeps {
  c: Controller
  ctx: Ctx
  settings: SettingsStore
  registry: RegistryStore
  selfUpdate: SelfUpdate
  account: Account
  system: System
  /** For the version notes on GitHub. */
  fetch?: FetchLike
  /** Language of the system or of the browser that called. */
  autoLang: (ctx?: CallContext) => Lang
  /** The security report (tests: with a fake managed policy). */
  reports?: SecurityReports
  /** The library backup in Drive (tests: with a fake Drive and temp folder). */
  backup?: DriveBackup
  /** The hooks and permissions tab (tests: with a fake managed policy). */
  hooks?: Hooks
  profiles?: Profiles
  rules?: Rules
  /** Runs a task of tools.ts (tests: without the thread). Without it, the controller's thread. */
  tool?: RunTool
  /** The team policy of this computer. Without it, the one of `ctx`. */
  policy?: AgentPolicy
  /** The live GitHub counts (tests: with a fake fetch and clock). Without it, made from `fetch`. */
  github?: GitHubCountsSource
  /** What a released commit changes, before updating (tests: with a fake reader). Without it, made from the controller's runner. */
  releases?: ReleaseReader
  /** Whether this computer applies the limits of a connector (tests: with a fake answer). */
  sandbox?: () => Promise<Ready>
  /** Tells every window that a profile request was answered (core/profile-requests.md R6). */
  profileAnswered?: (request: ProfileRequest) => void
}

type Handlers = { [K in keyof SaCalls]: (...args: Parameters<SaCalls[K]>) => ReturnType<SaCalls[K]> | Awaited<ReturnType<SaCalls[K]>> }

export class ArgumentError extends Error {
  constructor(message?: string) {
    super(message)
    // The server recognizes it by name (responds 400) without importing this file.
    this.name = 'ArgumentError'
  }
}

/**
 * A change requested without the window key: becomes a pending request, which the real window shows for the user
 * to confirm. The call responds 403 "confirm".
 */
export class NeedsConfirmation extends Error {
  /** The request really was stored for the window to show (false: the user needs to redo it in the window with the key). */
  readonly stored: boolean
  constructor(stored = false) {
    super('confirm')
    this.name = 'NeedsConfirmation'
    this.stored = stored
  }
}

const text = (v: unknown, max = 500): string => {
  if (typeof v !== 'string' || v.length > max) throw new ArgumentError('text')
  return v
}
const stringList = (v: unknown, max = 200): string[] => {
  if (!Array.isArray(v) || v.length > max) throw new ArgumentError('list')
  return v.map((x) => text(x, 200))
}
const yes = (v: unknown) => v === true
/** A hook or rule id of the library: source, hashes, event or list and place; never a path. */
const settingId = (v: unknown): string => {
  const id = text(v, 300)
  if (!/^[\w:.@-]{1,300}$/.test(id)) throw new ArgumentError('id')
  return id
}

/** The answers and the targets of "Criar", by their strict shape (manager/create-skill-screen.md R4): anything else is a 400. */
const skillAnswers = (v: unknown) => readSkillAnswers(v) ?? fail('answers')
const skillTo = (v: unknown) => readSkillTo(v) ?? fail('to')
const aiName = (v: unknown) => readAiName(v) ?? fail('ai')
const draft = (v: unknown) => readDraft(v) ?? fail('profile')
/** The repository of the Git backup: an address to check in the core, or null for the one kept. */
const gitUrl = (v: unknown): string | null => (v === null ? null : text(v, 1000))
const MARK = /^[0-9a-f]{64}$/
const gitMark = (v: unknown): string | null => (v === null || (typeof v === 'string' && MARK.test(v)) ? v : fail('mark'))
const gitSent = (v: unknown): GitSent | null => {
  if (v === null) return null
  const { at, mark } = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>
  if (typeof at !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(at) || Number.isNaN(Date.parse(at)) || typeof mark !== 'string' || !MARK.test(mark)) return fail('sent')
  return { at, mark }
}
/** The target of an analysis (analyze-in-the-window.md R2): the key of an entry or an address, nothing else; a path is a 400. */
const analysisTarget = (v: unknown): { key: string } | { url: string } => {
  const o = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>
  if (Object.keys(o).length !== 1) return fail('target')
  return typeof o.key === 'string' ? { key: text(o.key) } : typeof o.url === 'string' ? { url: text(o.url) } : fail('target')
}
const projectId = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{16}$/.test(v) ? v : fail('project'))
const ruleRequest = (v: unknown) => readRuleRequest(v) ?? fail('rule')
const shownIds = (v: unknown) => readIds(v) ?? fail('plan')
function fail(what: string): never {
  throw new ArgumentError(what)
}

/** Where a job came from, in its `job` line of the log. */
type JobSource = 'window' | 'site' | 'connector' | 'link' | 'terminal'
/** A pending request in the agent comes from the MCP connector (`/api/request`, source `app`) or from a call without the window key (`link`). */
const SOURCE: Record<RequestOrigin, JobSource> = { site: 'site', app: 'connector', link: 'link' }
/** What the window may say about a request that came in its own address (log.md R11); anything else is its own action. */
const FROM_URL: readonly JobSource[] = ['site', 'terminal', 'link']
export const windowSource = (v: unknown): JobSource => (FROM_URL.includes(v as JobSource) ? (v as JobSource) : 'window')

/** What the window can change (`lastCheck` belongs only to the agent). */
const FROM_WINDOW: (keyof Settings)[] = ['lang', 'theme', 'base', 'autoCheck', 'notify', 'autoUpdate', 'reportedGpu', 'contextWindow', 'accountHintClosed', 'dismissedTips']

/** Lets through only known settings with valid values. */
export const validSettings = (patch: unknown): Partial<Settings> => onlyValidSettings(patch, FROM_WINDOW)

export function validTarget(t: unknown): OpenTarget {
  const o = (t || {}) as Record<string, unknown>
  if (typeof o.url === 'string') return { url: text(o.url, 2000) }
  if (typeof o.path === 'string') return { path: text(o.path, 2000) }
  if (typeof o.reveal === 'string') return { reveal: text(o.reveal, 2000) }
  throw new ArgumentError('target')
}

export function createRpc(d: RpcDeps) {
  const { c, ctx, settings, registry, account, selfUpdate } = d
  // The context of each call lives only inside it: after an await, the language and the window key are still
  // its own, even with another call running at the same time.
  const context = new AsyncLocalStorage<CallContext>()
  const callScope = {
    get current(): CallContext | undefined {
      return context.getStore()
    },
  }
  const lang = (): Lang => {
    const s = settings.get().lang
    return s === 'pt' || s === 'en' ? s : d.autoLang(callScope.current)
  }
  const T = () => texts(lang())
  /** The installed thing with its name in the language of the window, for the title and the steps of a job. */
  const said = (e: Entry): Entry => ({ ...e, name: entryName(e, c.installedIndex.byId, lang()) })
  const opts = () => ({ lang: lang(), pc: c.hw?.pc || null })
  const paths = () => ({ base: ctx.base, claudeDir: ctx.claudeDir, home: ctx.home })
  const reports = d.reports ?? createSecurityReports({ ctx, catalog: () => c.publicCatalog, version: () => c.version() })
  const hooks = d.hooks ?? createHooks({ ctx, projects: () => c.projectFolders() })
  const policy = d.policy ?? createPolicy({ ctx, byId: () => c.installedIndex.byId })
  const profiles = d.profiles ?? createProfiles({ ctx, catalog: () => c.catalog, policy })
  const rules = d.rules ?? createRules({ ctx, catalog: () => c.catalog, projects: () => c.projectFolders(), policy: () => policy.read(), fetch: () => (process.env.SA_NO_NET ? undefined : ((d.fetch ?? fetch) as typeof fetch)) })
  const tool: RunTool = d.tool ?? ((task) => c.runTool(task))
  const place = () => ({ home: ctx.home, env: { ...ctx.env }, os: ctx.os, catalog: c.catalog })
  const backup =
    d.backup ??
    createDriveBackup({ ctx, catalog: () => c.catalog, privateUnread: () => c.privateUnread(), policy: () => policy.read(), store: () => account.backupStore(), computer: () => account.computer(), driveError: (e) => account.driveError(e), tool, place, jobsBusy: () => c.jobs.busy(), holdJobs: (fn) => c.jobs.hold(fn) })
  const gitBackup = createGitBackup({ place, privateUnread: () => c.privateUnread(), policy: () => policy.read(), tool, jobsBusy: () => c.jobs.busy(), holdJobs: (fn) => c.jobs.hold(fn) })
  const analysis = createAnalysis({ entry: (key) => c.entryByKey(key), catalog: () => c.catalog, policy: () => policy.read(), home: ctx.home, tool, offline: () => !!process.env.SA_NO_NET })
  const github = d.github ?? createGitHubCounts({ fetch: d.fetch })
  const releases = d.releases ?? createReleaseReader({ exec: () => c.exec, net: () => !process.env.SA_NO_NET })
  const skills = createSkillMaker(ctx)

  /** Runs only with the window key. Without it, stores the request for the window to show and refuses the call. */
  function inWindow(action: RequestAction | null, ids: string[] = []) {
    if (callScope.current?.confirmed) return
    const stored = !!action && ids.length > 0 && c.handleRequest(ids, 'link', action) === true
    throw new NeedsConfirmation(stored)
  }
  /** The AI an install goes to: one of the vocabulary and on this computer, else a 400 (manage-cursor-and-codex.md R15). */
  function destination(v: unknown): InstallAi {
    if (v === undefined || v === null) return 'claude'
    const ai = INSTALL_AIS.find((x) => x === v)
    if (!ai || (ai !== 'claude' && !c.ops.destinations().includes(ai))) throw new ArgumentError('ai')
    return ai
  }
  /**
   * The plan, with its catalog rules planned file by file (manager/install-plan-and-advanced-use.md R25). Their text is
   * downloaded, so without the window key the plan only shows the command of each.
   */
  async function planOf(ids: string[], ai: InstallAi, asked: unknown) {
    const p = await planWithLimits(ids, ai, asked)
    const list = p.items.filter((i) => i.status !== 'skip' && c.index.byId[i.id]?.i?.t === 'rulefile').map((i) => i.id)
    if (!list.length || !callScope.current?.confirmed) return p
    const { rules: planned, step } = await rules.inPlan(list, ai, lang())
    return withRules(p, planned, ai, step)
  }
  /** The plan, with what its connectors can be limited to. Only the window sends limits: a request carries ids, never a list (core/sandboxed-connector.md R17). */
  async function planWithLimits(ids: string[], ai: InstallAi, asked: unknown): Promise<ReturnType<typeof c.ops.installPlan>> {
    const build = (sandbox?: Parameters<typeof c.ops.installPlan>[3]['sandbox']) => c.ops.installPlan(ids, c.catalog, c.index, { ...opts(), ai, sandbox })
    const lists = asked === undefined || asked === null ? null : (readLimitLists(asked) ?? fail('limits'))
    const open = build()
    const view = connectorsOf(open.items.filter((i) => i.status !== 'skip').flatMap((i) => (c.index.byId[i.id]?.i ? [c.index.byId[i.id]!] : [])), ai)
    if (!view) return open
    const ready = view.why ? null : await (d.sandbox ?? (() => sandboxReady(ctx.os === 'win' ? 'win32' : ctx.os === 'mac' ? 'darwin' : process.platform)))()
    if (ready && !ready.ok) view.why = ready.why
    if (!lists) return { ...open, sandbox: view }
    // Asked for limits that cannot be had: the plan says why, and installs no connector open.
    const { limits, problems } = checkLimits(lists, { home: ctx.home, protect: protectedPaths(ctx.claudeDir, ctx.home) })
    const plan = build({ limits: problems.length ? NO_LIMITS_OPEN : limits, can: !!ready?.ok, launcher: `specialist-agent@${c.version()}` })
    return { ...plan, sandbox: { ...view, limits, ...(problems.length ? { problems } : {}) } }
  }
  /**
   * The confirmation of a change to one entry. A pending request names catalog items, that is, the Claude Code ones: a
   * change to another AI's entry stores none and answers none, or it would come back as a change in Claude Code.
   */
  function changeOf(e: Entry, action: RequestAction, from: unknown, change: PolicyChange): JobSource {
    if (isOtherAi(e)) {
      inWindow(null)
      policy.check(change)
      return windowSource(from)
    }
    inWindow(action, itemsOf([e.key]))
    policy.check(change)
    return handled(action, itemsOf([e.key]), from)
  }
  /** Whether the row that was clicked is not this entry: the list changed after the window read it, and the key is of another one now. */
  const isOther = (e: Entry, mark: unknown) => mark !== undefined && mark !== null && text(mark, 100) !== e.mark
  /** The catalog items of an entry, by its name and by what it runs: the policy judges only what is linked to the catalog. */
  const linked = (e: Entry) => [...(e.itemId ? [e.itemId] : []), ...(e.runs ?? [])]
  const itemsOf = (keys: string[]) => [...new Set(keys.map((k) => c.entryByKey(k)?.itemId).filter((x): x is string => !!x))]
  /** The `claude plugin details` answers by plugin id and version (usage.md R24). */
  const pluginDetails = new Map<string, ReturnType<Controller['claude']['details']>>()

  const handlers: Handlers = {
    boot: async (): Promise<BootData> => ({
      version: c.version(),
      os: ctx.os,
      lang: lang(),
      autoLang: d.autoLang(callScope.current),
      settings: settings.get(),
      catalog: c.catalog,
      feed: c.feed,
      community: c.community,
      tips: c.tips,
      registry: registry.get(),
      state: c.stateForWindow(),
      hw: c.hw,
      usage: c.usage,
      jobs: c.jobs.list(),
      paths: paths(),
      request: c.pendingRequest,
      update: selfUpdate.get(),
      account: account.get(),
    }),
    scan: async () => (await c.rescan(), c.stateForWindow()),
    check: async () => (await c.checkUpdates({ refresh: true }), c.stateForWindow()),
    plan: async (ids, ai, limits) => {
      const p = await planOf(stringList(ids), destination(ai), limits)
      return { ...p, steps: p.steps.map(({ run: _run, ...s }) => s), fingerprint: await planFingerprint(p) }
    },
    install: async (ids, warningsRead, fingerprint, from, to, limits) => {
      // Only blocked items asked for (security-phase-2 R13): nothing to install, and the agent refuses before it opens the window.
      const asked = stringList(ids)
      if (asked.length && asked.every((id) => isBlockedItem(c.index.byId[id]))) throw new ArgumentError('blocked')
      const ai = destination(to)
      // A stored request has no AI, that is, Claude Code: an install for another AI is refused without storing one.
      inWindow(ai === 'claude' ? 'install' : null, asked)
      const p = await samePlan(await planOf(asked, ai, limits), fingerprint)
      if (p.sandbox?.problems?.length) fail('limits')
      // One refused item refuses the whole request (core/team-policy.md R8, R14).
      if (p.policyProblem) policy.check({})
      if (p.refused?.length) throw new PolicyRefused(policyStops({ enable: p.refused.map((r) => r.id) }, c.index.byId, policy.read()))
      // A plan with an advanced-use item or pack only runs with the read-the-warnings check from the plan box.
      const active = p.items.filter((i) => i.status !== 'skip').map((i) => i.id)
      if (!yes(warningsRead) && planHasAdvanced(p.items.map((i) => i.id), active, c.index.byId, c.catalog?.packs || [])) throw new ArgumentError('warnings')
      const written = (p.rules ?? []).filter(planRuleGoes)
      if (!yes(warningsRead) && written.some((r) => r.plan!.warn)) throw new ArgumentError('warnings')
      const source = handled('install', stringList(ids), from)
      const n = p.items.filter((i) => i.status !== 'skip').length
      const title = ai === 'claude' ? T().install(n) : T().installIn(n, AI_LABEL[ai])
      // `elsewhere`: what went into another AI, which is not "já tenho" in registry.json (it holds Claude Code's and the programs).
      // Neither is a rule: the "Regras" screen reads the ones that are in each AI.
      const elsewhere = [...p.items.filter((i) => i.ai && i.ai !== 'claude').map((i) => i.id), ...written.map((r) => r.id)]
      return c.jobs.add({ kind: 'install', title, steps: p.steps, targets: p.items.map((i) => i.id), meta: { source, ai, elsewhere } })
    },
    update: async (keys, from) => {
      inWindow('update', itemsOf(stringList(keys)))
      policy.check({ enable: stringList(keys).flatMap((k) => { const e = c.entryByKey(k); return e ? [afterUpdate(e, c.statusInfo(e.key))] : [] }) })
      const source = handled('update', itemsOf(stringList(keys)), from)
      // As in toggle and remove: without the permission (skill without a remote, builtin plugin), nothing enters the queue.
      const list = stringList(keys)
        .map(c.entryByKey)
        .filter((e): e is Entry => !!e && e.can.update)
      const steps = list.flatMap((e) => c.ops.updateSteps(said(e), c.index.byId[e.itemId || ''] || null, { ...opts(), status: c.statusInfo(e.key) }))
      if (!steps.length) return null
      // Stores the version in use of each one (and the plan's SA- code) for "Voltar versão". If it was not saved, the job starts with the warning.
      await c.versions.beforeUpdate(list, c.index.byId)
      const title = list.length === 1 ? T().update(said(list[0]!).name) : T().updateMany(list.length)
      return c.jobs.add({ kind: 'update', title, steps: [...unsavedWarning(c.versions.unsaved(), T()), ...steps], targets: list.map((e) => e.key), meta: { source } })
    },
    toggle: async (key, on, from, mark) => {
      const e = c.entryByKey(text(key))
      if (!e || !e.can.toggle || isOther(e, mark)) return null
      const enable = yes(on)
      const source = changeOf(e, enable ? 'enable' : 'disable', from, enable ? { enable: linked(e) } : { leave: linked(e) })
      const steps = c.ops.toggleSteps(said(e), enable, { lang: lang() })
      return c.jobs.add({ kind: enable ? 'enable' : 'disable', title: enable ? T().enable(said(e).name) : T().disable(said(e).name), steps, targets: [e.key], meta: { source } })
    },
    remove: async (key, from, mark) => {
      const e = c.entryByKey(text(key))
      if (!e || !e.can.remove || isOther(e, mark)) return null
      const source = changeOf(e, 'remove', from, { leave: linked(e) })
      return c.jobs.add({ kind: 'remove', title: T().remove(said(e).name), steps: c.ops.removeSteps(said(e), { lang: lang() }), targets: [e.key], meta: { source } })
    },
    rollback: async (key, from) => {
      const e = c.entryByKey(text(key))
      const v = e ? c.versions.previous(e.key) : null
      if (!e || !v) return null
      inWindow('rollback', [e.key])
      policy.check({ enable: linked(e) })
      const source = handled('rollback', [e.key], from)
      const steps = rollbackSteps(v, said(e), T())
      if (!steps.length) return null
      return c.jobs.add({ kind: 'rollback', title: T().rollback(said(e).name), steps, targets: [e.key], meta: { source } })
    },
    ignoreVersion: async (key, version) => {
      inWindow(null)
      const k = text(key)
      if (!c.entryByKey(k)) throw new ArgumentError('key')
      const v = version === null ? null : text(version, 64)
      if (v !== null && !/^[\w.+-]{1,64}$/.test(v)) throw new ArgumentError('version')
      c.versions.ignore(k, v)
      c.pushState()
      return c.stateForWindow()
    },
    changelog: async (key) => {
      const e = c.entryByKey(text(key))
      if (!e) return null
      const m = c.index.byId[e.itemId || ''] || null
      // The repository of a private item is not asked about on the internet (core/private-catalog.md R17).
      const f = process.env.SA_NO_NET || isPrivate(m) ? undefined : d.fetch
      const log = await whatsNew(e, m, c.statusInfo(e.key), c.versions.previous(e.key), f, lang())
      // A released commit adds its summary, what it starts to ask for and the instruction text (rollback-skip-whats-new.md R25).
      const release = log && (await releases(e, m, c.statusInfo(e.key), c.versions.previous(e.key)))
      return log && release ? { ...log, release } : log
    },
    // Everything that changes something (even metadata and the job list) only runs through the window with the key: the cookie and the Bearer only read.
    cancel: async (id) => (inWindow(null), c.jobs.cancel(text(id))),
    // Accepting a marketplace command is also a change: only through the window.
    answer: async (id, value) => (inWindow(null), c.jobs.answer(text(id), value === null ? null : text(value, 2000))),
    // The other windows also remove the finished jobs: the new list goes to all of them through the `jobs` event.
    clearJobs: async () => {
      inWindow(null)
      c.jobs.clearFinished()
      const stringList = c.jobs.list()
      c.send('jobs', stringList)
      return stringList
    },
    usage: async (refresh) => (yes(refresh) || !c.usage ? c.refreshUsage() : c.usage),
    hw: async (refresh) => {
      // "Detectar de novo" also reads the Claude Code version again (claude-code-version.md R2).
      if (yes(refresh)) void c.recheckClaude().catch(() => undefined)
      return c.detectHw(yes(refresh))
    },
    details: async (key) => {
      const e = c.entryByKey(text(key))
      if (!e) return null
      if (e.source === 'plugin') {
        // One `claude plugin details` per plugin version while the agent runs: every window that opens asks for the
        // context share (usage.md R24), and the CLI is not run again for an answer it already gave. A failure is not kept.
        const at = `${e.id}\n${e.version || ''}\n${e.commit || ''}`
        let p = pluginDetails.get(at)
        if (!p) {
          p = c.claude.details(e.id.split('@')[0] || '').then((r) => r || null)
          pluginDetails.set(at, p)
          void p.then((r) => r || pluginDetails.delete(at), () => pluginDetails.delete(at))
        }
        return p
      }
      return e.tokens ? { tokens: e.tokens } : null
    },
    settings: async (patch) => {
      // Every setting changes what the agent does (the base folder changes where installs go): only through the window.
      inWindow(null)
      const valid = validSettings(patch)
      // A base folder that is not an absolute path, does not exist or cannot be written is refused, and nothing changes:
      // otherwise the installs would only fail later, inside the job.
      const asked = patch && typeof patch === 'object' && 'base' in patch
      if (asked && (valid.base === undefined || (valid.base !== '' && !canWriteIn(valid.base)))) throw new ArgumentError('base')
      const s = settings.set(valid)
      if (valid.base !== undefined) {
        const old = ctx.base
        ctx.base = s.base || createEnv({ home: ctx.home }).base
        // Nothing is moved: the folders of the old base leave the list now, not on the next scan. What the app installed in them
        // loses the app's mark; otherwise it would come back as "já tenho", without the folder and with no way to remove it.
        if (ctx.base !== old) for (const e of c.entries) if (e.source === 'folder' && e.itemId && registry.get().items[e.itemId]?.via === 'app') registry.unmark(e.itemId)
        await c.rescan()
        // The free disk in My PC is that of the base folder: another folder may be on another disk.
        c.detectHw(true).catch(() => undefined)
      }
      if (valid.reportedGpu !== undefined) c.resendHw()
      if (valid.autoUpdate !== undefined) selfUpdate.setAuto(s.autoUpdate)
      return { settings: s, lang: lang(), paths: paths() }
    },
    mark: async (id, on) => {
      inWindow(null)
      const item = text(id, 200)
      // The mark of an item of a newer app can go, never come (core/catalog-validate-download.md R26).
      if (!(yes(on) ? c.index : c.installedIndex).byId[item]) return null
      if (yes(on)) registry.mark(item, 'mark')
      else registry.unmark(item)
      await c.rescan()
      return registry.get()
    },
    open: async (target) => {
      inWindow(null)
      const t = validTarget(target)
      if ('url' in t) return d.system.openUrl(t.url)
      if ('path' in t) return d.system.openFolder(t.path)
      return d.system.reveal(t.reveal)
    },
    // Copying belongs to the window itself (browser clipboard).
    copy: async () => false,
    pickFolder: async () => (inWindow(null), d.system.pickFolder(ctx.base, T().pickFolder)),
    decode: async (code) => {
      const t = text(code, 2000)
      return isSetupCode(t) ? decodeCode(t).filter((id) => c.publicIndex.byId[id]) : null
    },
    dismissRequest: async () => (c.pendingRequest = null),
    dismissProfileRequest: async (request) => {
      const r = readProfileRequest(request) ?? fail('profile')
      inWindow(null)
      d.profileAnswered?.(r)
      return null
    },
    // Taking skills to the web: generates the .zip to upload on Claude.ai and keeps the list, with what changed since the upload
    webList: async () => c.web.list(c.entryByKey),
    webExport: async (key) => {
      inWindow(null)
      const e = c.entryByKey(text(key))
      if (!e) return { ok: false, code: 'no-item' }
      // Only builds again what is missing or out of date: the .zip the user may be uploading right now stays as it is.
      const r = c.web.exportSkills(e, { onlyIfStale: true })
      if (r.ok && !c.isPrivateEntry(e)) account.webSent(r.files.map((f) => `${e.key}/${f.name}`), e.itemId, true)
      return r
    },
    webMarkSent: async (key, names, on) => {
      inWindow(null)
      return c.web.markSent(text(key), stringList(names), yes(on), c.entryByKey)
    },
    webForget: async (key, name) => {
      inWindow(null)
      const k = text(key)
      const only = name == null ? null : text(name, 200)
      const before = c.web.get(k)
      const list = c.web.forget(k, only, c.entryByKey)
      const gone = (before?.files || []).filter((f) => !only || f.name === only)
      if (before && gone.length && !c.isPrivateEntry({ id: before.key, name: before.name, itemId: before.itemId })) account.webSent(gone.map((f) => `${before.key}/${f.name}`), before.itemId, false)
      return list
    },
    updateCheck: async () => selfUpdate.check(),
    updateDownload: async () => selfUpdate.download(),
    updateInstall: async () => (inWindow(null), selfUpdate.install()),
    accountLogin: async () => (inWindow(null), account.signIn()),
    accountCancel: async () => account.cancel(),
    accountLogout: async () => (inWindow(null), account.signOut()),
    accountSync: async () => account.sync(),
    accountFocus: async () => (account.onFocus(), account.get()),
    accountErase: async () => (inWindow(null), account.erase()),
    accountDismiss: async (itemId) => (inWindow(null), account.dismiss(text(itemId, 200))),
    // "Desconectar as outras janelas": only the calling window keeps its key; the tabs and the installed app enter again.
    revokeWindows: async () => (inWindow(null), callScope.current?.onlyThisWindow?.() ?? 0),
    // The app's own trash: reading the size is free; emptying deletes for good, so only with the key, after the window's confirmation.
    trashInfo: async () => c.ownTrash.info(),
    emptyTrash: async () => (inWindow(null), c.ownTrash.empty()),
    // Where each agent of the usage log comes from: names, kinds and paths, never the content of a file (usage.md R19).
    agentSources: async (names) => c.agentSources(stringList(names, 50)),
    // The security report: viewing reads only and is free; saving writes a file, so only with the key, then the folder (security-report.md R9).
    securityReport: async () => reports.read(lang()),
    saveSecurityReport: async () => {
      inWindow(null)
      const folder = await d.system.pickFolder(ctx.home, T().pickReportFolder)
      if (!folder) return { ok: false }
      return { ok: true, path: reports.save(folder, lang()) }
    },
    // The library backup in Drive: listing reads only; sending, the plan and the restore only with the key (drive-backup-and-export.md R1).
    backupList: async () => backup.list(),
    backupNow: async () => (inWindow(null), backup.backupNow(lang())),
    backupPlan: async (id, different) => (inWindow(null), backup.plan(text(id, 200), lang(), different === true)),
    backupRestore: async (id, mark, different) => (inWindow(null), backup.restore(text(id, 200), text(mark, 64), lang(), different === true)),
    // Hooks and permission rules: reading is free; switching one off or on only with the key, as a queue job (hooks-and-permissions.md R2, R6, R7).
    hooksAndPermissions: async () => hooks.read(lang()),
    settingOff: async (id) => {
      inWindow(null)
      const job = hooks.offJob(settingId(id), lang())
      return job && c.jobs.add({ kind: 'disable', title: job.title, steps: job.steps, targets: [`setting:${settingId(id)}`], meta: { source: 'window' } })
    },
    settingOn: async (id) => {
      inWindow(null)
      const job = hooks.onJob(settingId(id), lang())
      return job && c.jobs.add({ kind: 'enable', title: job.title, steps: job.steps, targets: [`setting:${settingId(id)}`], meta: { source: 'window' } })
    },
    // The window sends the name, never a path: the agent finds the file again and only moves its own find to the trash (usage.md R21).
    // id: the id of the line the person confirmed (a hash of its path, never a path). The agent trashes only the file of its
    // own new find with that id: a usage read that reordered or changed the projects in between cannot point to another file.
    // Without an id, only a name with a single file.
    removeAgent: async (name, id) => {
      inWindow(null)
      const [found] = c.agentSources([text(name, 200)])
      if (!found?.path || (found.kind !== 'user' && found.kind !== 'project')) return { ok: false, kept: null }
      const lines = [{ path: found.path, id: found.id }, ...(found.also || [])]
      let path: string | undefined
      if (id === undefined || id === null) path = lines.length === 1 ? found.path : undefined
      else {
        if (typeof id !== 'string' || !/^[0-9a-f]{16}$/.test(id)) throw new ArgumentError('id')
        path = lines.find((l) => l.id === id)?.path
      }
      if (!path) return { ok: false, kept: null }
      const kept = await d.system.trash(path).catch(() => false as const)
      if (!kept) return { ok: false, kept: null }
      c.recordRemoved({ id: `claude:agent:${found.name}`, name: found.name, ai: 'claude', kind: 'files', from: path, to: kept })
      return { ok: true, kept }
    },
    // Runs `claude update` on this computer: only with the key, after the window's confirmation (claude-code-version.md R10).
    claudeUpdate: async () => {
      inWindow(null)
      if (!c.claudeCode.installed()) return null
      return c.jobs.add({ kind: 'claude-update', title: T().claudeUpdate, steps: c.claudeCode.updateSteps(lang()), targets: ['claude'], meta: { source: 'window' } })
    },
    // The call only says which action to run: no argument of it goes into the command, which the agent builds alone (R12).
    claudeUpdateAdmin: async () => {
      inWindow(null)
      const steps = c.claudeCode.adminSteps(lang())
      if (!steps) return null
      return c.jobs.add({ kind: 'claude-update', title: T().claudeUpdateAdmin, steps, targets: ['claude'], meta: { source: 'window' } })
    },
    // Only reads: no key (R2).
    claudeCheck: async () => c.recheckClaude(),
    // The live star and fork counts of the product repository (community.md R14, R15): reads only, no key, no argument.
    // The repository is the feed's, never one the window names, so the call cannot point the agent at another address.
    githubCounts: async () => github.get(readGithubCounts(c.feed?.github)?.repo ?? PRODUCT_REPO),
    // "Criar" (manager/create-skill-screen.md R2 to R4): the preview reads only and needs no key; the save needs it. The window
    // sends answers and AI names, never a path.
    skillPreview: async (answers, to) => skills.preview(skillAnswers(answers), skillTo(to)),
    skillCreate: async (answers, to) => {
      // A wrong shape is a 400 with or without the key (R19); then the key.
      const [a, dest] = [skillAnswers(answers), skillTo(to)]
      inWindow(null)
      return skills.create(a, dest)
    },
    // "Num projeto" (R6): the folder comes from the agent's own dialog and stays in the agent; the window gets only its id.
    // Opening a dialog on this computer is the window's, so only with the key, as pickFolder.
    skillProject: async () => {
      inWindow(null)
      return skills.keepProject(await d.system.pickFolder(ctx.home, T().pickSkillProject))
    },
    // "Perfis" (profiles-screen.md): reading and the previews are free; every write, and the two jobs, only with the key (R19).
    // A wrong shape is a 400 with or without it.
    profiles: async () => profiles.view(lang()),
    profilePreview: async (target, ai) => profiles.preview(typeof target === 'string' ? text(target, 32) : draft(target), aiName(ai), lang()),
    restorePreview: async (ai) => profiles.restorePreview(aiName(ai), lang()),
    profileSave: async (v, isNew) => {
      const p = draft(v)
      inWindow(null)
      return profiles.save(p, yes(isNew), lang())
    },
    profileDelete: async (id) => {
      const p = text(id, 32)
      inWindow(null)
      return profiles.remove(p, lang())
    },
    profilePin: async (name, on) => {
      const n = text(name, 200).trim() || fail('name')
      inWindow(null)
      return profiles.pin(n, yes(on), lang())
    },
    budgetSave: async (v, tokens) => {
      const ai = aiName(v)
      if (tokens !== null && !(Number.isSafeInteger(tokens) && tokens > 0)) throw new ArgumentError('budget')
      inWindow(null)
      return profiles.budget(ai, tokens, lang())
    },
    profileApply: async (id, v, shown) => {
      const [p, ai, plan] = [text(id, 32), aiName(v), shownIds(shown)]
      inWindow(null)
      const job = profiles.applyJob(p, ai, plan, lang())
      return job && c.jobs.add({ kind: 'profile', title: job.title, steps: job.steps, targets: [job.target], meta: { source: 'window' } })
    },
    profileRestore: async (v, shown) => {
      const [ai, plan] = [aiName(v), shownIds(shown)]
      inWindow(null)
      const job = profiles.restoreJob(ai, plan, lang())
      return job && c.jobs.add({ kind: 'restore', title: job.title, steps: job.steps, targets: [job.target], meta: { source: 'window' } })
    },
    // The size of the open Claude Code sessions, for the cache warning: reads only, no path and no message text (cache-cost-warning.md R7).
    sessions: async () => openSessions({ claudeDir: ctx.claudeDir }),
    // The backup in the person's own Git repository (git-backup-screen.md): the address and the sends are free to read; a
    // plan already runs git and reaches the network, so it needs the key too.
    gitBackup: async () => gitBackup.info(),
    gitPush: async (url, sent) => {
      const [address, shown] = [gitUrl(url), gitSent(sent)]
      inWindow(null)
      return gitBackup.push(address, shown, lang())
    },
    gitPull: async (url, mark, different) => {
      const [address, shown] = [gitUrl(url), gitMark(mark)]
      inWindow(null)
      return gitBackup.pull(address, shown, different === true, lang())
    },
    // The analysis of something from outside the catalog (analyze-in-the-window.md R1): it reads the disk and may reach the
    // network, so it needs the key; nothing is kept.
    analyze: async (v, network) => {
      const target = analysisTarget(v)
      inWindow(null)
      return (await analysis.run(target, yes(network))) ?? fail('target')
    },
    stopAnalysis: async () => (inWindow(null), analysis.stop()),
    // "Regras e sobreposição" (rules-and-overlap.md): reading is free; the CLAUDE.md and the library only with the key.
    rules: async (project) => rules.view(project === null ? null : projectId(project), lang()),
    unifyRules: async (project) => {
      const id = projectId(project)
      inWindow(null)
      return rules.unify(id) ?? fail('project')
    },
    rulePlan: async (v) => {
      const r = ruleRequest(v)
      inWindow(null)
      return (await rules.plan(r)) ?? fail('project')
    },
    ruleApply: async (v, mark, read) => {
      const [r, shown] = [ruleRequest(v), gitMark(mark) ?? fail('mark')]
      inWindow(null)
      return (await rules.apply(r, shown, yes(read))) ?? fail('project')
    },
    overlap: async () => tool({ tool: 'overlap', place: place() }),
    libraryPreview: async (id, ai, on) => profiles.movePreview(text(id, 300), aiName(ai), yes(on), lang()),
    libraryMove: async (id, v, on, shown) => {
      const [item, ai, plan] = [text(id, 300), aiName(v), shownIds(shown)]
      inWindow(null)
      const job = profiles.moveJob(item, ai, yes(on), plan, lang())
      return job && c.jobs.add({ kind: yes(on) ? 'enable' : 'disable', title: job.title, steps: job.steps, targets: [job.target], meta: { source: 'window' } })
    },
  }

  const methods = new Set(Object.keys(handlers))

  /**
   * Confirmed by the window, the job handles the items of the pending request with the same action: they leave the request. With no item
   * left, the request goes away; with leftovers, the rest stays pending (and the windows receive the rest). A job for another
   * item or another action does not touch it. Returns the job's source for the log: the request's (`connector` for the MCP connector's `/api/request`,
   * `link` for a call without the window key) or, when the job handles no item of the request, the source the window sent for a
   * request that came in its own address (`site`, `terminal`, `link`; log.md R11), else `window`.
   */
  function handled(action: RequestAction, ids: string[], from?: unknown): JobSource {
    const p = c.pendingRequest
    if (!p || (p.action || 'install') !== action) return windowSource(from)
    const rest = p.ids.filter((id) => !ids.includes(id))
    if (rest.length === p.ids.length) return windowSource(from)
    c.pendingRequest = rest.length ? { ...p, ids: rest } : null
    return SOURCE[p.from]
  }

  async function call(method: string, args: unknown[], callCtx: CallContext) {
    const fn = handlers[method as keyof SaCalls] as ((...a: unknown[]) => unknown) | undefined
    if (!fn) throw new ArgumentError('method')
    return context.run(callCtx, () => inOperation(() => fn(...args)))
  }

  return { methods, call, handlers }
}

/** What a plan runs, as the window shows it: SHA-256 of the steps without `run` and of each item with its status. */
export async function planFingerprint(p: { steps: readonly object[]; items: readonly { id: string; status: string }[]; ai?: string; rules?: readonly PlanRule[] }): Promise<string> {
  const steps = p.steps.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'run')))
  const data = new TextEncoder().encode(JSON.stringify({ ai: p.ai ?? 'claude', steps, items: p.items.map((i) => [i.id, i.status]), ...(p.rules ? { rules: p.rules.map((r) => [r.id, r.plan?.mark ?? r.error]) } : {}) }))
  return Buffer.from(await crypto.subtle.digest('SHA-256', data)).toString('hex')
}

/**
 * What runs on `install` is what the window showed: with `fingerprint` (that of the plan it showed) and the catalog, the PC
 * or the `reportedGpu` setting changed since `plan`, the call fails with `plan-changed` (400) and creates no job; the window then
 * shows the new plan. Without `fingerprint` (a window from before it), the plan built now runs, as before.
 */
async function samePlan<P extends Parameters<typeof planFingerprint>[0]>(p: P, shown: unknown): Promise<P> {
  if (shown != null && text(shown, 64) !== (await planFingerprint(p))) throw new ArgumentError('plan-changed')
  return p
}
