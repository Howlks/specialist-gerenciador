/// <reference path="./globals.d.ts" />
// O agente local do Specialist Agent: sobe o servidor em 127.0.0.1, carrega o que está instalado
// e cuida das tarefas em segundo plano (verificar atualizações, uso, PC, conta e a própria atualização).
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
  /** Pasta do pacote (dist): as threads, o catálogo e a janela (dist/interface). */
  distDir: string
  porta?: number
  /** Também escreve o registro no terminal. */
  console?: boolean
  /** Texto do carregador desta versão: ao subir de dentro da instalação, o agente regrava o iniciar.mjs com ele. */
  carregador?: string
}

export interface AgenteNoAr {
  porta: number
  /** Endereço que entra no gerenciador já com a sessão (código de entrada de uso único, vale 2 minutos). */
  urlEntrar: (ir?: string) => string
  parar: () => Promise<void>
}

/** O agente roda de dentro da instalação (~/.specialist-agent/agente/versoes/x.y.z)? Só então ele se atualiza sozinho. */
export const dentroDe = (pasta: string, raiz: string) => resolve(pasta).startsWith(resolve(raiz) + sep)

/** Já há um agente deste usuário rodando (a trava é dele): o segundo não sobe. */
export class AgenteJaNoAr extends Error {
  code = 'AGENTE_JA_NO_AR'
  pid: number
  constructor(pid: number) {
    super(`já há um agente deste usuário rodando (pid ${pid})`)
    this.pid = pid
  }
}

export async function iniciarAgente(o: OpcoesAgente): Promise<AgenteNoAr> {
  // Já foi lida pelo carregador: não passa para as tarefas e processos filhos, que não são a partida do reinício.
  delete process.env.SA_PROVA
  const ctx = createEnv({ home: process.env.SA_HOME || undefined })
  const log = criarLog({ dir: ctx.logsDir, console: !!o.console })
  let travou = false
  try {
    // Um agente por usuário: sem isto, a faixa de portas deixaria dois subirem juntos e um ficaria órfão.
    const dono = pegarTrava(ctx.estadoAgente, process.pid)
    if (dono !== null) {
      log.aviso('já há um agente deste usuário', { pid: dono })
      throw new AgenteJaNoAr(dono)
    }
    travou = true
    return await montarAgente(o, ctx, log)
  } catch (e) {
    if (travou) soltarTrava(ctx.estadoAgente, process.pid)
    // Em segundo plano ninguém vê o terminal: qualquer falha de subida deixa a causa no registro.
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
  // A URL leva um código de entrada de uso único, nunca o código secreto.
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
    // Pedido com nenhuma janela aberta: abre o gerenciador, que mostra o plano para a pessoa confirmar.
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

  /** Sobe a versão nova pelo carregador (que já aponta para ela) e encerra esta. */
  async function reiniciar() {
    await desligar(null)
    const carregador = join(ctx.agenteDir, 'iniciar.mjs')
    // SA_PROVA: só esta partida conta como a primeira tentativa da versão nova (o carregador gasta a prova).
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
  // Versão nova pronta e a última janela fechou: troca um minuto depois (um recarregar de página não conta).
  // Sem janela ninguém aprova: o que espera resposta é negado, senão a fila fica presa.
  eventos.aoFicarSemJanelas(() =>
    setTimeout(() => {
      if (!eventos.janelas()) c.jobs.negarAprovacoes()
      // A recusa fecha a tarefa mais adiante: só então a fila está livre para trocar de versão.
      setTimeout(() => atualizacao.talvezInstalar(), 1000).unref?.()
    }, 60e3).unref?.(),
  )

  // Conta Google: o client ID e o segredo vêm do build; sem os dois, a conta fica escondida.
  account = createAccount({
    // Rodando do código (sem o build do pacote), os valores não existem: a conta fica escondida.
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
    // Sem o estado ninguém acha este agente: não deixa o servidor no ar sem dono.
    await servidor.parar()
    throw e
  }
  // Morte pelo próprio processo (sinal, process.exit): a trava sai junto.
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

  // O resto carrega em segundo plano: a janela já pode abrir.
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
