/// <reference path="./globals.d.ts" />
// The Specialist Agent local agent: starts the server on 127.0.0.1, loads what is installed
// and takes care of the background jobs (check for updates, usage, PC, account and the agent self-update).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { hostname } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { setLibraryLanguage } from '@specialist-agent/core/node/context-controller'
import { ROUTES } from '../shared/routes.ts'
import { videoThumbnailsOn } from '../shared/site.ts'
import type { Lang } from '../shared/types.ts'
import { type Account, aroundFirstRead, createAccount } from './account/account.ts'
import { createVault } from './account/vault.ts'
import { createLocalProfile } from './account/local.ts'
import { updateLoader, confirmVersion, createSelfUpdate, cleanVersions } from './update.ts'
import { createController } from './controller.ts'
import { createEnv } from './env.ts'
import { ensureToken, writeState, clearProcess, takeLock, releaseLock } from './state.ts'
import { createEvents } from './events.ts'
import { buildPath, loginShellPath } from './exec.ts'
import { detectLang, inWindowLanguage, resolveLang } from './lang.ts'
import { createLog, errorTextWithoutPath } from './log.ts'
import { createProfiles, readProfileRequest } from './profiles.ts'
import { createRpc } from './rpc.ts'
import { type CallContext, DEFAULT_PORT, createLocalServer } from './server.ts'
import { PROGRAM_LIMIT, createSystem } from './system.ts'
import { createRegistry, createSettings } from './store.ts'

export interface AgentOptions {
  version: string
  /** Package folder (dist): the threads, the catalog and the window (dist/interface). */
  distDir: string
  port?: number
  /** Also writes the log to the terminal. */
  console?: boolean
  /** Loader text of this version: when starting from inside the install, the agent rewrites start.mjs with it. */
  launcher?: string
}

export interface RunningAgent {
  port: number
  /** Address that enters the manager already with the session (single-use entry code, valid for 2 minutes). */
  enterUrl: (goTo?: string) => string
  stop: () => Promise<void>
}

/** Does the agent run from inside the install (~/.specialist-agent/agent/versions/x.y.z)? Only then does it auto-update. */
export const isInside = (folder: string, root: string) => resolve(folder).startsWith(resolve(root) + sep)

/** An agent of this user is already running (the lock is its): the second one does not start. */
export class AgentAlreadyRunning extends Error {
  code = 'AGENTE_JA_NO_AR'
  pid: number
  constructor(pid: number) {
    super(`já há um agente deste usuário rodando (pid ${pid})`)
    this.pid = pid
  }
}

const systemLanguage = (): Lang => {
  const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return detectLang({ languages: [locale, process.env.LC_ALL || '', process.env.LANG || ''].filter(Boolean), timeZone })
}

export async function startAgent(o: AgentOptions): Promise<RunningAgent> {
  // Already read by the loader: not passed on to jobs and child processes, which are not the restart's launch.
  delete process.env.SA_PROOF
  // The file errors of specialist-context (editConfig, moveDir) follow the system's language until the settings are read.
  setLibraryLanguage(systemLanguage())
  const ctx = createEnv({ home: process.env.SA_HOME || undefined })
  const log = createLog({ dir: ctx.logsDir, console: !!o.console })
  let locked = false
  try {
    // One agent per user: without this, the port range would let two start together and one would be orphaned.
    const owner = takeLock(ctx.agentStateFile, process.pid)
    if (owner !== null) {
      log.warn('an agent of this user is already running', { pid: owner })
      throw new AgentAlreadyRunning(owner)
    }
    locked = true
    return await buildAgent(o, ctx, log)
  } catch (e) {
    if (locked) releaseLock(ctx.agentStateFile, process.pid)
    // In the background nobody sees the terminal: any startup failure leaves the cause in the log.
    if (!(e instanceof AgentAlreadyRunning)) log.error('the agent did not start', { code: (e as NodeJS.ErrnoException)?.code, error: errorTextWithoutPath(e, [ctx.base]) })
    throw e
  }
}

async function buildAgent(o: AgentOptions, ctx: ReturnType<typeof createEnv>, log: ReturnType<typeof createLog>): Promise<RunningAgent> {
  const settings = createSettings(ctx)
  if (settings.get().base) ctx.base = settings.get().base
  const registry = createRegistry(ctx)
  const token = ensureToken(ctx.agentStateFile)
  const events = createEvents()
  // The trash of a removal runs through the agent's executor: it belongs to the job, and the job's cancel kills it.
  const trashRun = (cmd: string, args: string[], input?: string) => c.exec.run(cmd, args, { input, timeout: PROGRAM_LIMIT }).then((r) => ({ status: r.code, stdout: r.out }))
  const system = createSystem({ os: ctx.os, env: process.env, home: ctx.home, ownTrash: ctx.trashDir, trashRun })
  const autoLang = (call?: CallContext): Lang => (call?.languages.length ? detectLang({ languages: call.languages, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) : systemLanguage())
  const langOf = (call?: CallContext) => resolveLang(settings.get().lang, autoLang(call))
  const lang = () => langOf()
  setLibraryLanguage(lang())
  let port = o.port ?? DEFAULT_PORT
  // The URL carries a single-use entry code, never the secret code.
  const enterUrl = (goTo = '/') => `http://127.0.0.1:${port}${ROUTES.enter}?c=${server.newEntryCode()}&to=${encodeURIComponent(goTo)}`
  let account: Account | null = null

  const c = createController({
    ctx,
    here: o.distDir,
    settings,
    registry,
    lang,
    version: o.version,
    emit: events.emit,
    log,
    fetch: (url, init) => fetch(url, init),
    openUrl: (url) => system.openUrl(url),
    trash: (p, signal) => system.trash(p, signal),
    // A request with no window open: opens the manager, which shows the plan for the user to confirm.
    onRequest: () => {
      if (!events.windows()) void system.openWindow(enterUrl('/'))
    },
    onChanged: () => {
      account?.refreshChosen()
      account?.syncSoon()
    },
  })

  const installed = isInside(o.distDir, ctx.agentDir) ? ctx.agentDir : null
  let shuttingDown = false
  async function shutDown(code: number | null) {
    if (shuttingDown) return
    shuttingDown = true
    log.info('stopping')
    c.exec.killAll()
    account?.stop()
    selfUpdate.stop()
    await server.stop()
    clearProcess(ctx.agentStateFile, process.pid)
    releaseLock(ctx.agentStateFile, process.pid)
    if (code !== null) process.exit(code)
  }

  /** Starts the new version through the loader (which already points to it) and ends this one. */
  async function restart() {
    await shutDown(null)
    const loader = join(ctx.agentDir, 'start.mjs')
    // SA_PROOF: only this launch counts as the first attempt of the new version (the loader uses up the proof).
    spawn(process.execPath, [loader, 'agent', 'start'], { detached: true, stdio: 'ignore', windowsHide: true, cwd: ctx.home, env: { ...process.env, SA_PROOF: '1' } }).unref()
    process.exit(0)
  }

  const selfUpdate = createSelfUpdate({
    version: o.version,
    dir: installed,
    auto: () => settings.get().autoUpdate,
    fetch: (url, init) => fetch(url, init),
    emit: (s) => events.emit('update', s),
    log,
    restart: () => void restart(),
    canRestart: () => !events.windows() && !c.jobs.busy(),
    busy: () => c.jobs.busy(),
  })
  // New version ready and the last window closed: switches one minute later (a page reload does not count).
  // Without a window nobody approves: whatever waits for an answer is denied, otherwise the queue gets stuck.
  events.onNoWindows(() =>
    setTimeout(() => {
      if (!events.windows()) c.jobs.denyApprovals()
      // The refusal closes the job further on: only then is the queue free to switch version.
      setTimeout(() => selfUpdate.maybeInstall(), 1000).unref?.()
    }, 60e3).unref?.(),
  )

  // Google account: the client ID and the secret come from the build; without both, the account stays hidden.
  account = createAccount({
    // Running from source (without the package build), the values do not exist: the account stays hidden.
    clientId: typeof __SA_GOOGLE_CLIENT_ID__ === 'undefined' ? '' : __SA_GOOGLE_CLIENT_ID__,
    clientSecret: typeof __SA_GOOGLE_SECRET__ === 'undefined' ? '' : __SA_GOOGLE_SECRET__,
    vault: createVault(join(ctx.accountDir, 'account.json')),
    local: createLocalProfile(ctx.accountDir),
    fetch: (url, init) => fetch(url, init),
    openBrowser: (url) => system.openUrl(url),
    lang,
    // Until a read of what is installed succeeds, the list is unknown (null), not empty (google-account.md R18).
    device: () => ({ name: hostname(), os: ctx.os, app: o.version, entries: c.accountEntries(), pc: c.hw?.pc }),
    knownItem: (id) => !!c.publicIndex.byId[id],
    emit: (s) => events.emit('account', s),
  })
  const profiles = createProfiles({ ctx, catalog: () => c.catalog })
  const rpc = createRpc({ c, ctx, profiles, settings, registry, selfUpdate, account, system, autoLang, fetch: (url, init) => fetch(url, init), profileAnswered: (r) => events.emit('profileAnswered', r) })
  const uiDir = join(o.distDir, 'interface')
  const server = createLocalServer({
    port,
    token,
    version: o.version,
    uiDir: existsSync(join(uiDir, 'index.html')) ? uiDir : null,
    methods: rpc.methods,
    call: inWindowLanguage(rpc.call, langOf),
    events,
    log,
    onRequest: (ids) => c.handleRequest(ids, 'app'),
    onProfileRequest: (body) => {
      const r = readProfileRequest(body)
      return r && profiles.canShow(r) ? { window: events.sendProfile(r) } : null
    },
    onShutdown: () => void shutDown(0),
    windowsFile: join(ctx.data, 'windows.json'),
    onWindowRequest: () => void system.openWindow(enterUrl('/')),
    roots: () => [ctx.base],
    videoThumbnails: () => videoThumbnailsOn(c.feed),
  })

  port = await server.start()
  try {
    writeState(ctx.agentStateFile, { port, pid: process.pid, version: o.version, startedAt: new Date().toISOString() })
  } catch (e) {
    // Without the state nobody finds this agent: does not leave the server up without an owner.
    await server.stop()
    throw e
  }
  // Death by the process itself (signal, process.exit): the lock goes with it.
  process.once('exit', () => releaseLock(ctx.agentStateFile, process.pid))
  log.info('agent up', { port: port, version: o.version, installed: !!installed })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void shutDown(0))
  if (installed) {
    try {
      confirmVersion(installed, o.version)
      cleanVersions(installed, o.version)
      if (o.launcher && updateLoader(installed, o.launcher)) log.info('loader updated')
    } catch (e) {
      log.warn('could not clean the old versions', { error: errorTextWithoutPath(e) })
    }
  }

  // The rest loads in the background: the window can already open.
  void (async () => {
    // The signed-in user from the vault before the first read, the account after it even when it fails, and a failed
    // read does not stop the rest of the start (google-account.md R18).
    await aroundFirstRead(
      account,
      async () => {
        const login = await loginShellPath(ctx.os, process.env)
        c.exec.setPath(buildPath({ os: ctx.os, home: ctx.home, env: process.env, loginPath: login }))
        await c.rescan()
      },
      (e) => log.error('the first read failed', { error: errorTextWithoutPath(e, [ctx.base]) }),
    )
    c.detectHw().catch(() => undefined)
    c.refreshUsage().catch(() => undefined)
    c.refreshRemote().catch(() => undefined)
    c.scheduleChecks()
    selfUpdate.start()
  })().catch((e) => log.error('loading failed', { error: errorTextWithoutPath(e, [ctx.base]) }))

  return { port, enterUrl, stop: () => shutDown(null) }
}
