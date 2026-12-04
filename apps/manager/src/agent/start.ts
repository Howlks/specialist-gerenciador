/// <reference path="./globals.d.ts" />
// The Specialist Agent local agent: starts the server on 127.0.0.1, loads what is installed
// and takes care of the background jobs (check for updates, usage, PC, account and the agent self-update).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { hostname } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { ROUTES } from '../shared/routes.ts'
import type { Lang } from '../shared/types.ts'
import { type Account, createAccount } from './account/account.ts'
import { createVault } from './account/vault.ts'
import { createLocalProfile } from './account/local.ts'
import { updateLoader, confirmVersion, createSelfUpdate, cleanVersions } from './update.ts'
import { createController } from './controller.ts'
import { createEnv } from './env.ts'
import { ensureToken, writeState, clearProcess, takeLock, releaseLock } from './state.ts'
import { createEvents } from './events.ts'
import { buildPath, loginShellPath } from './exec.ts'
import { detectLang, resolveLang } from './lang.ts'
import { createLog, errorTextWithoutPath } from './log.ts'
import { createRpc } from './rpc.ts'
import { type CallContext, DEFAULT_PORT, createLocalServer } from './server.ts'
import { PROGRAM_LIMIT, createSystem } from './system.ts'
import { createRegistry, createSettings } from './store.ts'

export interface AgentOptions {
  versao: string
  /** Package folder (dist): the threads, the catalog and the window (dist/interface). */
  distDir: string
  porta?: number
  /** Also writes the log to the terminal. */
  console?: boolean
  /** Loader text of this version: when starting from inside the install, the agent rewrites iniciar.mjs with it. */
  carregador?: string
}

export interface RunningAgent {
  porta: number
  /** Address that enters the manager already with the session (single-use entry code, valid for 2 minutes). */
  urlEntrar: (goTo?: string) => string
  parar: () => Promise<void>
}

/** Does the agent run from inside the install (~/.specialist-agent/agente/versoes/x.y.z)? Only then does it auto-update. */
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

export async function startAgent(o: AgentOptions): Promise<RunningAgent> {
  // Already read by the loader: not passed on to jobs and child processes, which are not the restart's launch.
  delete process.env.SA_PROVA
  // The file errors of specialist-context (editConfig, moveDir) come out in Portuguese, like the agent's own.
  useManagerLanguage()
  const ctx = createEnv({ home: process.env.SA_HOME || undefined })
  const log = createLog({ dir: ctx.logsDir, console: !!o.console })
  let locked = false
  try {
    // One agent per user: without this, the port range would let two start together and one would be orphaned.
    const owner = takeLock(ctx.estadoAgente, process.pid)
    if (owner !== null) {
      log.warn('an agent of this user is already running', { pid: owner })
      throw new AgentAlreadyRunning(owner)
    }
    locked = true
    return await buildAgent(o, ctx, log)
  } catch (e) {
    if (locked) releaseLock(ctx.estadoAgente, process.pid)
    // In the background nobody sees the terminal: any startup failure leaves the cause in the log.
    if (!(e instanceof AgentAlreadyRunning)) log.error('the agent did not start', { code: (e as NodeJS.ErrnoException)?.code, error: errorTextWithoutPath(e, [ctx.base]) })
    throw e
  }
}

async function buildAgent(o: AgentOptions, ctx: ReturnType<typeof createEnv>, log: ReturnType<typeof createLog>): Promise<RunningAgent> {
  const settings = createSettings(ctx)
  if (settings.get().base) ctx.base = settings.get().base
  const registry = createRegistry(ctx)
  const token = ensureToken(ctx.estadoAgente)
  const eventos = createEvents()
  // The trash of a removal runs through the agent's executor: it belongs to the job, and the job's cancel kills it.
  const trashRun = (cmd: string, args: string[], input?: string) => c.exec.run(cmd, args, { input, timeout: PROGRAM_LIMIT }).then((r) => ({ status: r.code, stdout: r.out }))
  const sistema = createSystem({ os: ctx.os, env: process.env, home: ctx.home, lixeiraPropria: ctx.lixeira, trashRun })
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const systemLanguage = (): Lang => detectLang({ languages: [Intl.DateTimeFormat().resolvedOptions().locale, process.env.LC_ALL || '', process.env.LANG || ''].filter(Boolean), timeZone: timeZone })
  const autoLang = (call?: CallContext): Lang => (call?.idiomas.length ? detectLang({ languages: call.idiomas, timeZone: timeZone }) : systemLanguage())
  const lang = () => resolveLang(settings.get().lang, systemLanguage())
  let porta = o.porta ?? DEFAULT_PORT
  // The URL carries a single-use entry code, never the secret code.
  const urlEntrar = (goTo = '/') => `http://127.0.0.1:${porta}${ROUTES.enter}?c=${server.novoCodigoDeEntrada()}&to=${encodeURIComponent(goTo)}`
  let account: Account | null = null

  const c = createController({
    ctx,
    here: o.distDir,
    settings,
    registry,
    lang,
    version: o.versao,
    emit: eventos.emitir,
    log,
    fetch: (url, init) => fetch(url, init),
    openUrl: (url) => sistema.abrirUrl(url),
    trash: (p, signal) => sistema.lixeira(p, signal),
    // A request with no window open: opens the manager, which shows the plan for the user to confirm.
    onRequest: () => {
      if (!eventos.janelas()) void sistema.abrirJanela(urlEntrar('/'))
    },
    onChanged: () => {
      account?.refreshChosen()
      account?.syncSoon()
    },
  })

  const installed = isInside(o.distDir, ctx.agenteDir) ? ctx.agenteDir : null
  let shuttingDown = false
  async function shutDown(code: number | null) {
    if (shuttingDown) return
    shuttingDown = true
    log.info('stopping')
    c.exec.killAll()
    account?.stop()
    atualizacao.stop()
    await server.parar()
    clearProcess(ctx.estadoAgente, process.pid)
    releaseLock(ctx.estadoAgente, process.pid)
    if (code !== null) process.exit(code)
  }

  /** Starts the new version through the loader (which already points to it) and ends this one. */
  async function restart() {
    await shutDown(null)
    const loader = join(ctx.agenteDir, 'iniciar.mjs')
    // SA_PROVA: only this launch counts as the first attempt of the new version (the loader uses up the proof).
    spawn(process.execPath, [loader, 'agent', 'start'], { detached: true, stdio: 'ignore', windowsHide: true, cwd: ctx.home, env: { ...process.env, SA_PROVA: '1' } }).unref()
    process.exit(0)
  }

  const atualizacao = createSelfUpdate({
    versao: o.versao,
    dir: installed,
    auto: () => settings.get().autoUpdate,
    fetch: (url, init) => fetch(url, init),
    emit: (s) => eventos.emitir('update', s),
    log,
    reiniciar: () => void restart(),
    podeReiniciar: () => !eventos.janelas() && !c.jobs.busy(),
    ocupado: () => c.jobs.busy(),
  })
  // New version ready and the last window closed: switches one minute later (a page reload does not count).
  // Without a window nobody approves: whatever waits for an answer is denied, otherwise the queue gets stuck.
  eventos.aoFicarSemJanelas(() =>
    setTimeout(() => {
      if (!eventos.janelas()) c.jobs.negarAprovacoes()
      // The refusal closes the job further on: only then is the queue free to switch version.
      setTimeout(() => atualizacao.talvezInstalar(), 1000).unref?.()
    }, 60e3).unref?.(),
  )

  // Google account: the client ID and the secret come from the build; without both, the account stays hidden.
  account = createAccount({
    // Running from source (without the package build), the values do not exist: the account stays hidden.
    clientId: typeof __SA_GOOGLE_CLIENT_ID__ === 'undefined' ? '' : __SA_GOOGLE_CLIENT_ID__,
    clientSecret: typeof __SA_GOOGLE_SECRET__ === 'undefined' ? '' : __SA_GOOGLE_SECRET__,
    vault: createVault(join(ctx.contaDir, 'conta.json')),
    local: createLocalProfile(ctx.contaDir),
    fetch: (url, init) => fetch(url, init),
    openBrowser: (url) => sistema.abrirUrl(url),
    lang,
    device: () => ({ name: hostname(), os: ctx.os, app: o.versao, entries: c.entries, pc: c.hw?.pc }),
    knownItem: (id) => !!c.index.byId[id],
    emit: (s) => eventos.emitir('account', s),
  })

  const rpc = createRpc({ c, ctx, settings, registry, atualizacao, account, sistema, autoLang, fetch: (url, init) => fetch(url, init) })
  const uiDir = join(o.distDir, 'interface')
  const server = createLocalServer({
    porta,
    token,
    versao: o.versao,
    uiDir: existsSync(join(uiDir, 'index.html')) ? uiDir : null,
    metodos: rpc.metodos,
    chamar: rpc.chamar,
    eventos,
    log,
    aoPedido: (ids) => c.handleRequest(ids, 'app'),
    aoDesligar: () => void shutDown(0),
    arquivoJanelas: join(ctx.data, 'janelas.json'),
    aoPedirJanela: () => void sistema.abrirJanela(urlEntrar('/')),
    raizes: () => [ctx.base],
  })

  porta = await server.iniciar()
  try {
    writeState(ctx.estadoAgente, { porta, pid: process.pid, versao: o.versao, iniciadoEm: new Date().toISOString() })
  } catch (e) {
    // Without the state nobody finds this agent: does not leave the server up without an owner.
    await server.parar()
    throw e
  }
  // Death by the process itself (signal, process.exit): the lock goes with it.
  process.once('exit', () => releaseLock(ctx.estadoAgente, process.pid))
  log.info('agent up', { port: porta, version: o.versao, installed: !!installed })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void shutDown(0))
  if (installed) {
    try {
      confirmVersion(installed, o.versao)
      cleanVersions(installed, o.versao)
      if (o.carregador && updateLoader(installed, o.carregador)) log.info('loader updated')
    } catch (e) {
      log.warn('could not clean the old versions', { error: errorTextWithoutPath(e) })
    }
  }

  // The rest loads in the background: the window can already open.
  void (async () => {
    const login = await loginShellPath(ctx.os, process.env)
    c.exec.setPath(buildPath({ os: ctx.os, home: ctx.home, env: process.env, loginPath: login }))
    await c.rescan()
    c.detectHw().catch(() => undefined)
    c.refreshUsage().catch(() => undefined)
    c.refreshRemote().catch(() => undefined)
    c.scheduleChecks()
    account?.start().catch(() => undefined)
    atualizacao.start()
  })().catch((e) => log.error('loading failed', { error: errorTextWithoutPath(e, [ctx.base]) }))

  return { porta, urlEntrar, parar: () => shutDown(null) }
}
