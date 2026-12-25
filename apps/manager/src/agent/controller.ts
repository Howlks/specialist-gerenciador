// The agent state: catalog, what is installed, status, PC, usage and the queue.
import { Worker } from 'node:worker_threads'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { applyOverrides } from '@specialist-agent/core/hardware'
import { withNewer } from '@specialist-agent/core/newer-types'
import { privateCheck } from '@specialist-agent/core/backup/private'
import { MARKETPLACE_ADD, watchMarketplaces } from '@specialist-agent/core/node/marketplaces'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { type Removed, recordRemoval } from '@specialist-agent/core/node/removals'
import { hasPrivateFolder, loadPrivateCatalog, privatePaths } from '@specialist-agent/core/node/private-catalog'
import type { SaEvent, SaEvents } from '../shared/api.ts'
import { agentTrashFolders, projectAgentDirs, resolveAgents } from './agent-sources.ts'
import type { Catalog, CatalogItem, Pack } from '../shared/catalog.ts'
import { noUpdates, policyInfo } from '../shared/policy.ts'
import type { Entry, Hardware, HwError, Job, Lang, PlanRequest, PreviousInfo, PrivateCatalogInfo, RequestAction, RequestOrigin, ScanState, StatusInfo, UsageByDays } from '../shared/types.ts'
import { type FetchLike, indexCatalog, loadCatalog, localize, loadFeed, refreshCatalog, refreshFeed } from './catalog.ts'
import { loadCommunity, refreshCommunity } from './community.ts'
import { loadTips, refreshTips } from './tips.ts'
import { createClaude } from './claude.ts'
import { createClaudeCode } from './claude-code.ts'
import type { Ctx } from './env.ts'
import { createExec, pathKey } from './exec.ts'
import { fileStamp, readJson, writeJson } from './files.ts'
import { createJobs } from './jobs.ts'
import { type Log, errorTextWithoutPath } from './log.ts'
import { createOps } from './ops.ts'
import { createOwnTrash } from './own-trash.ts'
import { readPolicy } from './policy.ts'
import { type ScanResult, createScanner } from './scanner.ts'
import { ToolError, type RunTool, type ToolResults, type ToolTask } from './tools.ts'
import { S, createUpdater, fixedVersion, readStatuses } from './status.ts'
import type { RegistryStore, SettingsStore } from './store.ts'
import { withSkipped, rollbackHow, createVersions } from './versions.ts'
import { createWeb } from './web.ts'

const DAY = 24 * 3600e3
/** After a hash error the round runs once more this much later: longer than the 10 minutes the site's cache keeps a file. */
export const CATALOG_RETRY_MS = 15 * 60e3
const CHECK_EVERY = 6 * 3600e3
/** A thread asked to stop is terminated after this long: git has 3 s to end, and Windows can hold its folder for some more. */
const WORKER_STOP_MS = 20e3

/** Catalog index with the full items (the window's ones). */
interface AppIndex {
  byId: Record<string, CatalogItem>
  packById: Record<string, Pack>
}
const indexOf = (cat: Catalog) => indexCatalog(cat) as AppIndex

interface Deps {
  ctx: Ctx
  /** Folder with the threads (hw-worker.mjs, usage-worker.mjs and tools-worker.mjs). */
  here: string
  settings: SettingsStore
  registry: RegistryStore
  lang: () => Lang
  version: string
  /** Sends an event to the open windows. */
  emit: <E extends SaEvent>(event: E, data: SaEvents[E]) => void
  fetch: FetchLike
  openUrl: (url: string) => unknown
  /** Where it ended up in the app's own trash; false: it did not go. */
  trash: (path: string) => Promise<string | false>
  /** The terminal's: records all that one command removes as one removal. Without it, each removal is its own. */
  onRemoved?: (entry: Entry, removed: Removed) => void
  /** The terminal's: the language of the catalog names in the entries. The window translates them on its own. */
  namesIn?: () => Lang
  /** An install request arrived (from the site, the terminal or the MCP connector). */
  onRequest?: (request: PlanRequest) => void
  /** After each job that changes what is installed (to sync the account). */
  onChanged?: () => void
  /** The command runner (the tests pass one with an empty PATH); without it, the system one. */
  exec?: ReturnType<typeof createExec>
  /** The agent log: one `job` line per finished job. */
  log?: Log
}

export type Controller = ReturnType<typeof createController>

export function createController(d: Deps) {
  const { ctx, settings, registry } = d
  const exec = d.exec || createExec({ os: ctx.os, env: process.env, home: ctx.home })
  const claude = createClaude(ctx, exec)
  const claudeCode = createClaudeCode({ os: ctx.os, env: ctx.env, exec, claude })
  const scanner = createScanner(ctx, { claude, exec })
  const checker = createUpdater({ claude, exec })
  const web = createWeb(ctx)
  // The `.sa-trash` of the user's and of each known project's agents folder count too (settings.md R20).
  const ownTrash = createOwnTrash(ctx, web, () => agentTrashFolders([join(ctx.claudeDir, 'agents'), ...projectAgentDirs(agentFolders, ctx.home)]))
  const versions = createVersions({ ctx, exec, fetch: d.fetch })

  /** The public catalog alone: what leaves this computer, or comes from outside it, is compared with this one (core/private-catalog.md R16, R17). */
  let publicCatalog: Catalog = loadCatalog(ctx).cat
  let publicIndex = indexOf(publicCatalog)
  /** The public catalog with the private one of this computer joined: what the window shows and installs. */
  let catalog = publicCatalog
  let index = publicIndex
  /** With the items of a newer app too: for what is already installed and for the policy, never to install (core/catalog-validate-download.md R26). */
  let installedIndex = index
  let privateCatalog: PrivateCatalogInfo | null = null
  let privateStamp = ''
  joinPrivate()
  let feed = loadFeed(ctx)
  let community = loadCommunity(ctx)
  let tips = loadTips(ctx)
  let lastScan: ScanResult | null = null
  let statusStamp = fileStamp(ctx.statusFile)
  let statuses: Record<string, StatusInfo> = readStatuses(readJson<unknown>(ctx.statusFile, null))
  let hw: Hardware | null = null
  let usage: UsageByDays | null = null
  let checking = false
  /** The catalog the versions on the screen were compared with; null: the ones of the disk, of a catalog not known here. */
  let checkedWith: Catalog | null = null
  let pendingRequest: PlanRequest | null = null

  function send<E extends SaEvent>(channel: E, data: SaEvents[E]) {
    d.emit(channel, data)
  }

  /** Joins the private catalog of the disk again, without running git; it never fails (R17). */
  function joinPrivate(): void {
    privateStamp = stampOfPrivate()
    const own = loadPrivateCatalog(publicCatalog, ctx.data)
    // The same object when there is nothing to join: nothing downstream has to compare two catalogs.
    catalog = own && !own.problems.length ? (own.catalog as Catalog) : publicCatalog
    index = catalog === publicCatalog ? publicIndex : indexOf(catalog)
    installedIndex = catalog.newer?.length ? indexOf(withNewer(catalog)) : index
    privateCatalog = own
      ? { url: own.config.url, items: own.items, packs: own.packs, problems: own.problems.slice(0, 5) }
      : hasPrivateFolder(ctx.data)
        ? { url: null, items: 0, packs: 0, problems: [{ pt: 'não consegui ler a configuração do catálogo privado', en: 'could not read the configuration of the private catalog' }] }
        : null
  }

  /** The size and the date of its files: the terminal adds, updates and removes it while the agent runs. */
  function stampOfPrivate(): string {
    const p = privatePaths(ctx.data)
    return [p.dir, p.config, p.catalog]
      .map((f) => {
        const st = statSync(f, { throwIfNoEntry: false })
        return st ? (f === p.dir ? 'dir' : `${st.size}-${st.mtimeMs}`) : ''
      })
      .join('|')
  }

  /** Takes a change the terminal made to the private catalog, and sends the catalog to the windows. */
  function refreshPrivate(): void {
    if (stampOfPrivate() === privateStamp) return
    joinPrivate()
    send('catalog', catalog)
  }

  /** An installed thing of the private catalog, by its item or by a name of it: its name never leaves this computer. */
  function privateEntries(): (e: Pick<Entry, 'id' | 'name' | 'itemId'>) => boolean {
    if (!privateCatalog) return () => false
    const check = privateCheck(catalog)
    return (e) => isPrivate(installedIndex.byId[e.itemId || '']) || check.entry(e.id) || check.entry(e.name)
  }
  const privateUnread = () => !!privateCatalog?.problems.length

  /** The previous version of each thing that can be rolled back. */
  function previous(): Record<string, PreviousInfo> {
    const out: Record<string, PreviousInfo> = {}
    for (const [k, v] of Object.entries(versions.all())) {
      const how = rollbackHow(v, lastScan?.entries.find((e) => e.key === k))
      if (how) out[k] = { ...v, how }
    }
    return out
  }

  const policyOf = (entries: readonly Entry[]) => {
    const files = readPolicy(ctx)
    return { policy: policyInfo(files, installedIndex.byId, entries, (file) => homeTilde(file, ctx.home)), noUpdate: noUpdates(entries, statuses, installedIndex.byId, files) }
  }
  const stateForWindow = (): ScanState => ({
    entries: lastScan?.entries || [],
    statuses: withSkipped(statuses, versions.ignored()),
    previous: previous(),
    scannedAt: lastScan?.scannedAt || null,
    claudeCli: lastScan ? lastScan.claudeCli : null,
    ...(lastScan?.context ? { context: lastScan.context } : {}),
    checking,
    lastCheck: settings.get().lastCheck,
    claudeCode: claudeCode.state(),
    privateCatalog,
    // Read on each state: the file may have changed on the disk (core/team-policy.md R1, R14).
    ...policyOf(lastScan?.entries || []),
  })
  const pushState = () => send('state', stateForWindow())

  /** Takes what the terminal's `update`, `rollback`, `remove` and `list --check` wrote while the agent runs. */
  function refreshFromDisk(): void {
    registry.refresh()
    versions.refresh()
    const now = fileStamp(ctx.statusFile)
    if (!now || now === statusStamp) return
    const saved = readJson<unknown>(ctx.statusFile, null)
    if ((saved as { version?: unknown } | null)?.version !== 1) return
    statuses = readStatuses(saved)
    statusStamp = now
  }

  /** The things of a job in the queue, running or waiting. */
  const alive = () => new Set(jobs.list().flatMap((j) => (j.state === 'queued' || j.state === 'running' || j.state === 'waiting' ? j.targets : [])))

  async function rescan() {
    refreshFromDisk()
    // Before the read: the things in a job and the newest stored version of each one. A job that ends in the middle
    // of the read leaves the read with the version from before it.
    const before = alive()
    const since = versions.all()
    refreshPrivate()
    lastScan = await scanner.scan(catalog, registry.get())
    if (d.namesIn)
      for (const e of lastScan.entries) {
        const m = installedIndex.byId[e.itemId || '']
        if (m) e.name = e.name.replace(m.name, () => localize(m, d.namesIn!()).name)
      }
    // The Claude Code version for the banner: read once, again only when the claude on the PATH changed (claude-code-version.md R2).
    await claude.version().catch(() => null)
    // A stored version that is already the one in use leaves the list: an update that changed nothing (failed, cancelled, lost on
    // restart) or a rollback that already happened (including one done by the user). Left out are the things of a job alive
    // at some point of the read (the update will still run, the rollback will still remove the used one, or the read is from
    // before them) and those that got a new stored version during it.
    await versions.check(lastScan.entries, index.byId, { since, alive: (key) => before.has(key) || alive().has(key) })
    pushState()
    await checkFixed()
    return lastScan
  }

  /**
   * A catalog that arrived after the check may fix other versions: the things already checked that follow it are compared again
   * at once, without the network, so the version on the screen is the one that goes in (update-check.md R23, R24).
   */
  async function checkFixed() {
    if (checking || !lastScan || checkedWith === catalog) return
    checkedWith = catalog
    const keys = lastScan.entries.filter((e) => statuses[e.key] && !e.newer && fixedVersion(e, index.byId[e.itemId || ''])).map((e) => e.key)
    if (keys.length) await checkUpdates({ refresh: false, keys })
  }

  async function checkUpdates({ refresh = true, keys = null }: { refresh?: boolean; keys?: string[] | null } = {}) {
    if (checking || !lastScan) return statuses
    checking = true
    const used = catalog
    pushState()
    try {
      const list = keys ? lastScan.entries.filter((e) => keys.includes(e.key) || (e.itemId && keys.includes(e.itemId))) : lastScan.entries
      const res = await checker.check(list, used, { refresh, onProgress: (p) => send('progress', { kind: 'check', ...p }) })
      statuses = keys ? { ...statuses, ...res } : res
      if (!keys) checkedWith = used
      if (!keys) settings.set({ lastCheck: new Date().toISOString() })
      try {
        writeJson(ctx.statusFile, { version: 1, items: statuses })
        statusStamp = fileStamp(ctx.statusFile)
      } catch {
        // without saving: checks again next time
      }
    } finally {
      checking = false
      pushState()
    }
    // Another catalog arrived during the check.
    await checkFixed()
    return statuses
  }

  /**
   * Runs a thread. Without a useful answer, `erro` gives the reason: the message of what the thread threw or the code with which it
   * exited silently. The window builds the text in its own language. `signal` asks the thread to stop, so it can clean up after
   * itself; one that does not end in time is terminated.
   */
  function runWorker<T>(file: string, data: unknown, onMessage: (m: unknown) => T | null | undefined, signal?: AbortSignal): Promise<{ result: T | null; error: HwError | null }> {
    return new Promise((resolve) => {
      const reason = (e: unknown): HwError => ({ reason: String((e as Error)?.message || e) })
      let w: Worker
      try {
        w = new Worker(join(d.here, file), { workerData: data })
      } catch (e) {
        return resolve({ result: null, error: reason(e) })
      }
      let result: T | null = null
      let threw: HwError | null = null
      w.on('message', (m) => (result = onMessage(m) ?? result))
      // 'error' can come before a message the thread posted earlier; 'exit' comes after every message, so the answer waits for it.
      w.on('error', (e) => (threw = reason(e)))
      let late: NodeJS.Timeout | undefined
      const stop = () => {
        w.postMessage('stop')
        late = setTimeout(() => void w.terminate(), WORKER_STOP_MS)
      }
      if (signal?.aborted) stop()
      else signal?.addEventListener('abort', stop, { once: true })
      w.on('exit', (code) => {
        clearTimeout(late)
        signal?.removeEventListener('abort', stop)
        resolve({ result, error: result ? null : threw || { code: code } })
      })
    })
  }

  /** One task of tools.ts in its thread; what the thread threw is thrown here. */
  const runTool: RunTool = async <T extends ToolTask>(task: T, signal?: AbortSignal) => {
    const { result, error } = await runWorker<{ value: ToolResults[T['tool']] }>('tools-worker.mjs', { task, path: exec.path, pathKey: pathKey(process.env) }, (m) => m as { value: ToolResults[T['tool']] }, signal)
    if (!result) throw new ToolError(error?.reason, String(error?.code ?? 'thrown'))
    return result.value
  }

  /** The PC as read, with the GPU the user entered in My PC on top (the same rule as the terminal's --gpu and --vram). */
  function withGpu(h: Hardware | null): Hardware | null {
    const gpu = settings.get().reportedGpu
    if (!h?.pc || !gpu) return h
    try {
      return { ...h, pc: applyOverrides(h.pc, gpu) }
    } catch {
      return h
    }
  }

  /** Sends the PC to the window again (the entered GPU changed). */
  function resendHw() {
    if (hw) send('hw', withGpu(hw))
  }

  /** What the detection measures: the base folder (free disk) and the PATH (the tools). */
  const hwReadKey = () => ctx.base + '\0' + exec.path
  /** The key of the read that is in `hw`. */
  let currentHwKey = ''
  /** The detection that is running and the key it was requested with. */
  let readingHw: { key: string; p: Promise<Hardware | null> } | null = null

  function detectHw(refresh = false): Promise<Hardware | null> {
    const key = hwReadKey()
    // A read with another base folder or another PATH (the window asked before the login shell PATH arrived) is no good.
    if (hw && !refresh && currentHwKey === key) return Promise.resolve(withGpu(hw))
    // A request in the middle of a detection (the startup one, another click on "Detectar de novo"): waits for the same one, without another thread.
    if (readingHw && readingHw.key === key) return readingHw.p
    // The base folder or the PATH changed midway: detects again after the one that is running.
    const before = readingHw?.p
    const p: Promise<Hardware | null> = (before ? before.then(readHw, readHw) : readHw()).finally(() => {
      if (readingHw?.p === p) readingHw = null
    })
    readingHw = { key, p }
    return p
  }

  async function readHw() {
    const key = hwReadKey()
    const { result, error } = await runWorker<Hardware>('hw-worker.mjs', { os: ctx.os, path: exec.path, pathKey: pathKey(process.env), base: ctx.base }, (m) => m as Hardware)
    currentHwKey = key
    // The thread crashed: the window receives the reason and keeps the last read that worked (if any).
    hw = result || { ...(hw || { pc: null, prereqs: {}, freeDisk: null }), error: error || {} }
    send('hw', withGpu(hw))
    return withGpu(hw)
  }

  /** The folders where each agent was called (usage.md R23): only for agentSources, never sent to the window. */
  let agentFolders: Record<string, string[]> = {}
  /** Every folder a transcript ran in (usage.md R23): the projects the "Hooks e permissões" tab reads. Never sent to the window. */
  let projectFolders: string[] = []
  let readingUsage: Promise<UsageByDays | null> | null = null // the read that is running: two threads would write the same usage.json
  const refreshUsage = () => (readingUsage ||= readUsage().finally(() => (readingUsage = null))) // a request midway waits for the same one
  async function readUsage() {
    const { result: r } = await runWorker<UsageByDays>('usage-worker.mjs', { ctx: { projectsDir: ctx.projectsDir, usageFile: ctx.usageFile } }, (m) => {
      const msg = m as { type: string; done?: number; total?: number; totals?: UsageByDays; agentFolders?: Record<string, string[]>; projectFolders?: string[] }
      if (msg.type === 'progress') send('progress', { kind: 'usage', done: msg.done || 0, total: msg.total || 0 })
      if (msg.type === 'done' && msg.agentFolders) agentFolders = msg.agentFolders
      if (msg.type === 'done' && Array.isArray(msg.projectFolders)) projectFolders = msg.projectFolders
      return msg.type === 'done' ? msg.totals : null
    })
    if (r) {
      usage = r
      send('usage', usage)
      pushState()
    } else {
      // No result (the thread crashed after sending progress): the window releases the button and shows the error, instead of "reading".
      send('progress', { kind: 'usage', done: 0, total: 0, error: true })
    }
    return usage
  }

  /** Request from the site, the terminal, the MCP connector or a call without the window key. */
  function handleRequest(ids: string[], from: RequestOrigin = 'link', action: RequestAction = 'install'): boolean {
    // Roll back is per installed thing (key); the rest, per catalog item.
    // An install request comes from outside this window: it never reaches a private item (core/private-catalog.md R16).
    const items = action === 'install' ? publicIndex : installedIndex
    const known = action === 'rollback' ? ids.filter((k) => lastScan?.entries.some((e) => e.key === k)) : ids.filter((id) => items.byId[id])
    if (!known.length) return false
    pendingRequest = action === 'install' ? { ids: known, from } : { ids: known, from, action }
    send('request', pendingRequest)
    d.onRequest?.(pendingRequest)
    return true
  }

  async function onJobDone(job: Job, meta: Record<string, unknown> = {}) {
    // The history of what changed outlives the queue, which lives only in memory: no command line, no path, no output.
    d.log?.info('job', { action: job.kind, ids: job.targets, result: job.state, source: typeof meta.source === 'string' ? meta.source : 'window' })
    // What went into another AI is found by the scan of that AI: the registry marks only Claude Code's and the programs.
    const elsewhere = Array.isArray(meta.elsewhere) ? meta.elsewhere : []
    if (job.kind === 'install') for (const [id, r] of Object.entries(job.results)) if (r === 'ok' && !elsewhere.includes(id)) registry.mark(id, 'app')
    if (job.kind === 'rollback') for (const [key, r] of Object.entries(job.results)) if (r === 'ok') versions.markUsed(key)
    // The rescan also removes the stored version that ended up equal to the one in use (an update that changed nothing).
    await rescan()
    d.onChanged?.()
    if (job.kind === 'install' || job.kind === 'update' || job.kind === 'rollback') checkUpdates({ refresh: false, keys: job.targets }).catch(() => undefined)
  }

  /** An install step that adds a plugin marketplace records the one it brought, so the last removal can take it out. */
  const jobExec = {
    ...exec,
    shell: async (...args: Parameters<typeof exec.shell>) => {
      const record = MARKETPLACE_ADD.test(args[0]) ? watchMarketplaces(ctx) : null
      const r = await exec.shell(...args)
      record?.()
      return r
    },
  }
  const jobs = createJobs({ exec: jobExec, emit: (job) => send('job', job), openUrl: (url) => void d.openUrl(url), onDone: onJobDone })
  const ops = createOps({ ctx, claude, exec, trash: (p) => d.trash(p).catch(() => false as const), registry, items: () => installedIndex.byId, onRemoved: d.onRemoved ?? ((_e, r) => recordRemoval(ctx.home, [r])) })

  /** An agent file the usage screen took out, which has no entry in the list. Without the record the copy is still there, and the window says where. */
  const recordRemoved = (r: Removed) => {
    try {
      recordRemoval(ctx.home, [r])
    } catch (e) {
      d.log?.info('removal-not-recorded', { error: errorTextWithoutPath(e) })
    }
  }

  let retryPending = false
  /**
   * Right after a publish the site's cache can serve catalog.json and app.json from different builds for some minutes, so
   * a hash error runs the round once more 15 minutes later; the round that retries does not schedule another
   * (catalog-and-feed.md R2).
   */
  const retryLater = () => {
    if (retryPending) return
    retryPending = true
    setTimeout(() => {
      retryPending = false
      void round(true).catch(() => undefined)
    }, CATALOG_RETRY_MS).unref?.()
  }

  const refreshRemote = () => round(false)

  async function round(again: boolean) {
    if (process.env.SA_NO_NET) return
    const cat = await refreshCatalog(ctx, publicCatalog, d.fetch, d.log, again ? undefined : retryLater)
    if (cat) {
      publicCatalog = cat
      publicIndex = indexOf(cat)
      joinPrivate()
      send('catalog', catalog)
      await rescan()
    }
    const f = await refreshFeed(ctx, catalog.site, d.fetch, feed)
    if (f) {
      feed = f
      send('feed', feed)
    }
    // The community packs come from the same site, right after the feed (community.md R1).
    const cm = await refreshCommunity(ctx, catalog.site, d.fetch, community)
    if (cm) {
      community = cm
      send('community', community)
    }
    // The community tips come from the same site, right after the community packs (community-tips R17).
    const tp = await refreshTips(ctx, catalog.site, d.fetch, tips)
    if (tp) {
      tips = tp
      send('tips', tips)
    }
  }

  function scheduleChecks() {
    const s = settings.get()
    const stale = !s.lastCheck || Date.now() - Date.parse(s.lastCheck) > CHECK_EVERY
    if (s.autoCheck && stale && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => undefined)
    setInterval(() => {
      if (settings.get().autoCheck && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => undefined)
    }, CHECK_EVERY).unref?.()
    // The agent stays on for days: catalog, sponsorships and affiliates are fetched again once a day.
    setInterval(() => void refreshRemote().catch(() => undefined), DAY).unref?.()
  }

  /** "Verificar de novo" and "Detectar de novo": the Claude Code version read again, sent to the windows (claude-code-version.md R2). */
  async function recheckClaude() {
    await claudeCode.recheck().catch(() => null)
    pushState()
    return stateForWindow()
  }

  return {
    exec,
    claude,
    claudeCode,
    recheckClaude,
    runTool,
    web,
    ownTrash,
    ops,
    versions,
    jobs,
    send,
    rescan,
    pushState,
    stateForWindow,
    checkUpdates,
    detectHw,
    resendHw,
    refreshUsage,
    /** Where each agent of the usage log comes from (usage.md R19). */
    agentSources: (names: readonly string[]) => resolveAgents(names, { entries: lastScan?.entries || [], claudeDir: ctx.claudeDir, home: ctx.home, folders: agentFolders }),
    /** The folders of the last usage read (usage.md R23), for the hooks tab (hooks-and-permissions.md R1). */
    projectFolders: (): readonly string[] => projectFolders,
    handleRequest,
    refreshRemote,
    scheduleChecks,
    version: () => d.version,
    get catalog() {
      return catalog
    },
    get index() {
      return index
    },
    get installedIndex() {
      return installedIndex
    },
    /** Without the private items: for the account, the report, the codes and the links. */
    get publicCatalog() {
      return publicCatalog
    },
    get publicIndex() {
      return publicIndex
    },
    refreshPrivate,
    recordRemoved,
    /** The private catalog is here and cannot be used: what is private is not known. */
    privateUnread: () => (refreshPrivate(), privateUnread()),
    isPrivateEntry: (e: Pick<Entry, 'id' | 'name' | 'itemId'>) => privateEntries()(e),
    /** What the account may carry of this computer: nothing of the private catalog. null, that is, the last list stays: before the first read, and while what is private is not known. */
    accountEntries(): Entry[] | null {
      refreshPrivate()
      if (!lastScan || privateUnread()) return null
      const own = privateEntries()
      return lastScan.entries.filter((e) => !own(e))
    },
    get feed() {
      return feed
    },
    get community() {
      return community
    },
    get tips() {
      return tips
    },
    get hw() {
      return withGpu(hw)
    },
    get usage() {
      return usage
    },
    get entries() {
      return lastScan?.entries || []
    },
    get scannedAt() {
      return lastScan?.scannedAt || null
    },
    statusOf: (key: string) => statuses[key]?.status || S.UNKNOWN,
    statusInfo: (key: string): StatusInfo | null => statuses[key] || null,
    get pendingRequest() {
      return pendingRequest
    },
    set pendingRequest(r: PlanRequest | null) {
      const had = !!pendingRequest
      pendingRequest = r
      // The request is gone (confirmed or discarded): the other windows close its modal, so nobody confirms twice.
      if (had && !r) send('request', null)
      // Part of it was handled: the windows receive what is left, and the waiting one does not open with the items already done.
      else if (r) send('request', r)
    },
    entryByKey: (key: string) => lastScan?.entries.find((e) => e.key === key) || null,
  }
}
