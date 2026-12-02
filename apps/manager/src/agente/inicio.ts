/// <reference path="./globals.d.ts" />
// The Specialist Agent local agent: starts the server on 127.0.0.1, loads what is installed
// and takes care of the background jobs (check for updates, usage, PC, account and the agent self-update).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { hostname } from 'node:os'
import { join, resolve, sep } from 'node:path'
import type { Lang } from '../shared/types.ts'
import { type Account, createAccount } from './account/account.ts'
import { createCofre } from './account/cofre.ts'
import { createLocalProfile } from './account/local.ts'
import { atualizarCarregador, confirmarVersao, criarAtualizacao, limparVersoes } from './atualizacao.ts'
import { createController } from './controller.ts'
import { createEnv } from './env.ts'
import { garantirToken, gravarEstado, limparProcesso, pegarTrava, soltarTrava } from './estado.ts'
import { criarEventos } from './eventos.ts'
import { buildPath, loginShellPath } from './exec.ts'
import { detectLang, resolveLang } from './lang.ts'
import { criarLog, textoErro, textoErroSemCaminho } from './log.ts'
import { criarRpc } from './rpc.ts'
import { type ContextoChamada, PORTA_PADRAO, criarServidor } from './servidor.ts'
import { criarSistema } from './sistema.ts'
import { createRegistry, createSettings } from './store.ts'

export interface OpcoesAgente {
  versao: string
  /** Package folder (dist): the threads, the catalog and the window (dist/interface). */
  distDir: string
  porta?: number
  /** Also writes the log to the terminal. */
  console?: boolean
  /** Loader text of this version: when starting from inside the install, the agent rewrites iniciar.mjs with it. */
  carregador?: string
}

export interface AgenteNoAr {
  porta: number
  /** Address that enters the manager already with the session (single-use entry code, valid for 2 minutes). */
  urlEntrar: (ir?: string) => string
  parar: () => Promise<void>
}

/** Does the agent run from inside the install (~/.specialist-agent/agente/versoes/x.y.z)? Only then does it auto-update. */
export const dentroDe = (pasta: string, raiz: string) => resolve(pasta).startsWith(resolve(raiz) + sep)

/** An agent of this user is already running (the lock is its): the second one does not start. */
export class AgenteJaNoAr extends Error {
  code = 'AGENTE_JA_NO_AR'
  pid: number
  constructor(pid: number) {
    super(`já há um agente deste usuário rodando (pid ${pid})`)
    this.pid = pid
  }
}

export async function iniciarAgente(o: OpcoesAgente): Promise<AgenteNoAr> {
  // Already read by the loader: not passed on to jobs and child processes, which are not the restart's launch.
  delete process.env.SA_PROVA
  const ctx = createEnv({ home: process.env.SA_HOME || undefined })
  const log = criarLog({ dir: ctx.logsDir, console: !!o.console })
  let travou = false
  try {
    // One agent per user: without this, the port range would let two start together and one would be orphaned.
    const dono = pegarTrava(ctx.estadoAgente, process.pid)
    if (dono !== null) {
      log.aviso('já há um agente deste usuário', { pid: dono })
      throw new AgenteJaNoAr(dono)
    }
    travou = true
    return await montarAgente(o, ctx, log)
  } catch (e) {
    if (travou) soltarTrava(ctx.estadoAgente, process.pid)
    // In the background nobody sees the terminal: any startup failure leaves the cause in the log.
    if (!(e instanceof AgenteJaNoAr)) log.erro('o agente não subiu', { codigo: (e as NodeJS.ErrnoException)?.code, erro: textoErroSemCaminho(e) })
    throw e
  }
}

async function montarAgente(o: OpcoesAgente, ctx: ReturnType<typeof createEnv>, log: ReturnType<typeof criarLog>): Promise<AgenteNoAr> {
  const settings = createSettings(ctx)
  if (settings.get().base) ctx.base = settings.get().base
  const registry = createRegistry(ctx)
  const token = garantirToken(ctx.estadoAgente)
  const eventos = criarEventos()
  const sistema = criarSistema({ os: ctx.os, env: process.env, home: ctx.home, lixeiraPropria: ctx.lixeira })
  const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone
  const idiomaSistema = (): Lang => detectLang({ languages: [Intl.DateTimeFormat().resolvedOptions().locale, process.env.LC_ALL || '', process.env.LANG || ''].filter(Boolean), timeZone: fuso })
  const autoLang = (chamada?: ContextoChamada): Lang => (chamada?.idiomas.length ? detectLang({ languages: chamada.idiomas, timeZone: fuso }) : idiomaSistema())
  const lang = () => resolveLang(settings.get().lang, idiomaSistema())
  let porta = o.porta ?? PORTA_PADRAO
  // The URL carries a single-use entry code, never the secret code.
  const urlEntrar = (ir = '/') => `http://127.0.0.1:${porta}/entrar?c=${servidor.novoCodigoDeEntrada()}&ir=${encodeURIComponent(ir)}`
  let account: Account | null = null

  const c = createController({
    ctx,
    here: o.distDir,
    settings,
    registry,
    lang,
    version: o.versao,
    emit: eventos.emitir,
    fetch: (url, init) => fetch(url, init),
    openUrl: (url) => sistema.abrirUrl(url),
    trash: (p) => sistema.lixeira(p),
    // A request with no window open: opens the manager, which shows the plan for the user to confirm.
    onRequest: () => {
      if (!eventos.janelas()) void sistema.abrirJanela(urlEntrar('/'))
    },
    onChanged: () => {
      account?.refreshChosen()
      account?.syncSoon()
    },
  })

  const instalado = dentroDe(o.distDir, ctx.agenteDir) ? ctx.agenteDir : null
  let desligando = false
  async function desligar(codigo: number | null) {
    if (desligando) return
    desligando = true
    log.info('desligando')
    c.exec.killAll()
    account?.stop()
    atualizacao.stop()
    await servidor.parar()
    limparProcesso(ctx.estadoAgente, process.pid)
    soltarTrava(ctx.estadoAgente, process.pid)
    if (codigo !== null) process.exit(codigo)
  }

  /** Starts the new version through the loader (which already points to it) and ends this one. */
  async function reiniciar() {
    await desligar(null)
    const carregador = join(ctx.agenteDir, 'iniciar.mjs')
    // SA_PROVA: only this launch counts as the first attempt of the new version (the loader uses up the proof).
    spawn(process.execPath, [carregador, 'agente', 'iniciar'], { detached: true, stdio: 'ignore', windowsHide: true, cwd: ctx.home, env: { ...process.env, SA_PROVA: '1' } }).unref()
    process.exit(0)
  }

  const atualizacao = criarAtualizacao({
    versao: o.versao,
    dir: instalado,
    auto: () => settings.get().autoUpdate,
    fetch: (url, init) => fetch(url, init),
    emit: (s) => eventos.emitir('update', s),
    log,
    reiniciar: () => void reiniciar(),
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
    cofre: createCofre(join(ctx.contaDir, 'conta.json')),
    local: createLocalProfile(ctx.contaDir),
    fetch: (url, init) => fetch(url, init),
    openBrowser: (url) => sistema.abrirUrl(url),
    lang,
    device: () => ({ nome: hostname(), os: ctx.os, app: o.versao, entries: c.entries, pc: c.hw?.pc }),
    knownItem: (id) => !!c.index.byId[id],
    emit: (s) => eventos.emitir('account', s),
  })

  const rpc = criarRpc({ c, ctx, settings, registry, atualizacao, account, sistema, autoLang, fetch: (url, init) => fetch(url, init) })
  const uiDir = join(o.distDir, 'interface')
  const servidor = criarServidor({
    porta,
    token,
    versao: o.versao,
    uiDir: existsSync(join(uiDir, 'index.html')) ? uiDir : null,
    metodos: rpc.metodos,
    chamar: rpc.chamar,
    eventos,
    log,
    aoPedido: (ids) => c.handleRequest(ids, 'app'),
    aoDesligar: () => void desligar(0),
    arquivoJanelas: join(ctx.data, 'janelas.json'),
    aoPedirJanela: () => void sistema.abrirJanela(urlEntrar('/')),
  })

  porta = await servidor.iniciar()
  try {
    gravarEstado(ctx.estadoAgente, { porta, pid: process.pid, versao: o.versao, iniciadoEm: new Date().toISOString() })
  } catch (e) {
    // Without the state nobody finds this agent: does not leave the server up without an owner.
    await servidor.parar()
    throw e
  }
  // Death by the process itself (signal, process.exit): the lock goes with it.
  process.once('exit', () => soltarTrava(ctx.estadoAgente, process.pid))
  log.info('agente no ar', { porta, versao: o.versao, instalado: !!instalado })
  for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(sinal, () => void desligar(0))
  if (instalado) {
    try {
      confirmarVersao(instalado, o.versao)
      limparVersoes(instalado, o.versao)
      if (o.carregador && atualizarCarregador(instalado, o.carregador)) log.info('carregador atualizado')
    } catch (e) {
      log.aviso('não limpei as versões antigas', { erro: textoErro(e) })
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
  })().catch((e) => log.erro('falha ao carregar', { erro: textoErro(e) }))

  return { porta, urlEntrar, parar: () => desligar(null) }
}
