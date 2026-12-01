// O estado do agente: catálogo, o que está instalado, status, PC, uso e a fila.
import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import { applyOverrides } from '@specialist-agent/core/hardware'
import type { SaEvent, SaEvents } from '../shared/api.ts'
import type { Catalog, CatalogItem, Pack } from '../shared/catalog.ts'
import type { Hardware, HwErro, Job, Lang, PlanRequest, PreviousInfo, RequestAction, RequestOrigin, ScanState, StatusInfo, UsageByDays } from '../shared/types.ts'
import { type FetchLike, indexCatalog, loadCatalog, loadFeed, refreshCatalog, refreshFeed } from './catalog.ts'
import { createClaude } from './claude.ts'
import type { Ctx } from './env.ts'
import { createExec, pathKey } from './exec.ts'
import { readJson, writeJson } from './files.ts'
import { createJobs } from './jobs.ts'
import { createOps } from './ops.ts'
import { type ScanResult, createScanner } from './scanner.ts'
import { S, createUpdater } from './status.ts'
import type { RegistryStore, SettingsStore } from './store.ts'
import { comIgnoradas, comoVolta, criarVersoes } from './versoes.ts'
import { createWeb } from './web.ts'

const DIA = 24 * 3600e3
const CHECK_EVERY = 6 * 3600e3

/** Índice do catálogo com os itens completos (os da janela). */
interface AppIndex {
  byId: Record<string, CatalogItem>
  packById: Record<string, Pack>
}
const indexOf = (cat: Catalog) => indexCatalog(cat) as AppIndex

interface Deps {
  ctx: Ctx
  /** Pasta com as threads (hw-worker.mjs e usage-worker.mjs). */
  here: string
  settings: SettingsStore
  registry: RegistryStore
  lang: () => Lang
  version: string
  /** Manda um evento para as janelas abertas. */
  emit: <E extends SaEvent>(event: E, data: SaEvents[E]) => void
  fetch: FetchLike
  openUrl: (url: string) => unknown
  /** true: lixeira do sistema; texto: onde ficou na pasta própria; false: não saiu. */
  trash: (path: string) => Promise<boolean | string>
  /** Chegou um pedido de instalação (do site, do terminal ou do conector MCP). */
  onRequest?: (request: PlanRequest) => void
  /** Depois de cada tarefa que mexe no que está instalado (para sincronizar a conta). */
  onChanged?: () => void
  /** O executor dos comandos (os testes passam um com PATH vazio); sem ele, o do sistema. */
  exec?: ReturnType<typeof createExec>
}

export type Controller = ReturnType<typeof createController>

export function createController(d: Deps) {
  const { ctx, settings, registry } = d
  const exec = d.exec || createExec({ os: ctx.os, env: process.env, home: ctx.home })
  const claude = createClaude(ctx, exec)
  const scanner = createScanner(ctx, { claude, exec })
  const checker = createUpdater({ claude, exec })
  const web = createWeb(ctx)
  const versoes = criarVersoes({ ctx, exec, fetch: d.fetch })

  let catalog: Catalog = loadCatalog(ctx).cat
  let index = indexOf(catalog)
  let feed = loadFeed(ctx)
  let lastScan: ScanResult | null = null
  let statuses: Record<string, StatusInfo> = readJson<{ items?: Record<string, StatusInfo> } | null>(ctx.statusFile, {})?.items || {}
  let hw: Hardware | null = null
  let usage: UsageByDays | null = null
  let checking = false
  let pendingRequest: PlanRequest | null = null

  function send<E extends SaEvent>(channel: E, data: SaEvents[E]) {
    d.emit(channel, data)
  }

  /** A versão anterior de cada coisa que dá para voltar. */
  function previous(): Record<string, PreviousInfo> {
    const out: Record<string, PreviousInfo> = {}
    for (const [k, v] of Object.entries(versoes.todas())) {
      const how = comoVolta(v, lastScan?.entries.find((e) => e.key === k))
      if (how) out[k] = { ...v, how }
    }
    return out
  }

  const stateForWindow = (): ScanState => ({
    entries: lastScan?.entries || [],
    statuses: comIgnoradas(statuses, versoes.ignoradas()),
    previous: previous(),
    scannedAt: lastScan?.scannedAt || null,
    claudeCli: lastScan ? lastScan.claudeCli : null,
    checking,
    lastCheck: settings.get().lastCheck,
  })
  const pushState = () => send('state', stateForWindow())

  /** As coisas de uma tarefa na fila, rodando ou em espera. */
  const vivas = () => new Set(jobs.list().flatMap((j) => (j.state === 'queued' || j.state === 'running' || j.state === 'waiting' ? j.targets : [])))

  async function rescan() {
    // Antes da leitura: as coisas numa tarefa e a versão guardada mais nova de cada uma. Uma tarefa que termina no meio
    // da leitura deixa a leitura com a versão de antes dela.
    const antes = vivas()
    const desde = versoes.todas()
    lastScan = await scanner.scan(catalog, registry.get())
    // A versão guardada que já é a em uso sai da lista: atualização que não mudou nada (falhou, cancelada, perdida ao
    // reiniciar) ou volta que já aconteceu (inclusive a feita pela pessoa). Ficam de fora as coisas de uma tarefa viva
    // em algum momento da leitura (a atualização ainda vai rodar, a volta ainda vai tirar a usada, ou a leitura é de
    // antes delas) e as que ganharam uma versão guardada nova durante ela.
    await versoes.conferir(lastScan.entries, index.byId, { desde, vivo: (key) => antes.has(key) || vivas().has(key) })
    pushState()
    return lastScan
  }

  async function checkUpdates({ refresh = true, keys = null }: { refresh?: boolean; keys?: string[] | null } = {}) {
    if (checking || !lastScan) return statuses
    checking = true
    pushState()
    try {
      const list = keys ? lastScan.entries.filter((e) => keys.includes(e.key) || (e.itemId && keys.includes(e.itemId))) : lastScan.entries
      const res = await checker.check(list, catalog, { refresh, onProgress: (p) => send('progress', { kind: 'check', ...p }) })
      statuses = keys ? { ...statuses, ...res } : res
      if (!keys) settings.set({ lastCheck: new Date().toISOString() })
      try {
        writeJson(ctx.statusFile, { versao: 1, items: statuses })
      } catch {
        // sem gravar: verifica de novo na próxima
      }
    } finally {
      checking = false
      pushState()
    }
    return statuses
  }

  /**
   * Roda uma thread. Sem resposta útil, `erro` diz o motivo: a mensagem do que a thread lançou ou o código com que ela
   * saiu calada. A janela monta o texto no idioma dela.
   */
  function runWorker<T>(file: string, data: unknown, onMessage: (m: unknown) => T | null | undefined): Promise<{ result: T | null; erro: HwErro | null }> {
    return new Promise((resolve) => {
      const motivo = (e: unknown): HwErro => ({ motivo: String((e as Error)?.message || e) })
      let w: Worker
      try {
        w = new Worker(join(d.here, file), { workerData: data })
      } catch (e) {
        return resolve({ result: null, erro: motivo(e) })
      }
      let result: T | null = null
      w.on('message', (m) => (result = onMessage(m) ?? result))
      w.on('error', (e) => resolve({ result, erro: result ? null : motivo(e) }))
      w.on('exit', (code) => resolve({ result, erro: result ? null : { codigo: code } }))
    })
  }

  /** O PC lido com a placa que a pessoa informou no Meu PC por cima (a mesma regra do --gpu e do --vram do terminal). */
  function comPlaca(h: Hardware | null): Hardware | null {
    const placa = settings.get().placa
    if (!h?.pc || !placa) return h
    try {
      return { ...h, pc: applyOverrides(h.pc, placa) }
    } catch {
      return h
    }
  }

  /** Manda à janela o PC de novo (a placa informada mudou). */
  function mostrarHw() {
    if (hw) send('hw', comPlaca(hw))
  }

  /** O que a detecção mede: a pasta base (o disco livre) e o PATH (as ferramentas). */
  const chaveHw = () => ctx.base + '\0' + exec.path
  /** A chave da leitura que está em `hw`. */
  let hwChave = ''
  /** A detecção que está rodando e a chave com que foi pedida. */
  let lendoHw: { chave: string; p: Promise<Hardware | null> } | null = null

  function detectHw(refresh = false): Promise<Hardware | null> {
    const chave = chaveHw()
    // Leitura com outra pasta base ou outro PATH (a janela pediu antes de chegar o PATH do shell de login) não serve.
    if (hw && !refresh && hwChave === chave) return Promise.resolve(comPlaca(hw))
    // Pedido no meio de uma detecção (a do início, outro clique em "Detectar de novo"): espera a mesma, sem outra thread.
    if (lendoHw && lendoHw.chave === chave) return lendoHw.p
    // A pasta base ou o PATH mudou no meio: detecta de novo depois da que está rodando.
    const antes = lendoHw?.p
    const p: Promise<Hardware | null> = (antes ? antes.then(lerHw, lerHw) : lerHw()).finally(() => {
      if (lendoHw?.p === p) lendoHw = null
    })
    lendoHw = { chave, p }
    return p
  }

  async function lerHw() {
    const chave = chaveHw()
    const { result, erro } = await runWorker<Hardware>('hw-worker.mjs', { os: ctx.os, path: exec.path, pathKey: pathKey(process.env), base: ctx.base }, (m) => m as Hardware)
    hwChave = chave
    // A thread caiu: a janela recebe o motivo e fica com a última leitura que deu certo (se houver).
    hw = result || { ...(hw || { pc: null, prereqs: {}, discoLivre: null }), erro: erro || {} }
    send('hw', comPlaca(hw))
    return comPlaca(hw)
  }

  let lendoUso: Promise<UsageByDays | null> | null = null // a leitura que roda: duas threads gravariam o mesmo usage.json
  const refreshUsage = () => (lendoUso ||= lerUso().finally(() => (lendoUso = null))) // pedido no meio espera a mesma
  async function lerUso() {
    const { result: r } = await runWorker<UsageByDays>('usage-worker.mjs', { ctx: { projectsDir: ctx.projectsDir, usageFile: ctx.usageFile } }, (m) => {
      const msg = m as { type: string; done?: number; total?: number; totals?: UsageByDays }
      if (msg.type === 'progress') send('progress', { kind: 'usage', done: msg.done || 0, total: msg.total || 0 })
      return msg.type === 'done' ? msg.totals : null
    })
    if (r) {
      usage = r
      send('usage', usage)
      pushState()
    } else {
      // Sem resultado (a thread caiu depois de mandar progresso): a janela solta o botão e mostra o erro, em vez de "lendo".
      send('progress', { kind: 'usage', done: 0, total: 0, erro: true })
    }
    return usage
  }

  /** Pedido vindo do site, do terminal, do conector MCP ou de uma chamada sem a chave da janela. */
  function handleRequest(ids: string[], from: RequestOrigin = 'link', action: RequestAction = 'install'): boolean {
    // Voltar versão é por coisa instalada (chave); o resto, por item do catálogo.
    const known = action === 'rollback' ? ids.filter((k) => lastScan?.entries.some((e) => e.key === k)) : ids.filter((id) => index.byId[id])
    if (!known.length) return false
    pendingRequest = action === 'install' ? { ids: known, from } : { ids: known, from, action }
    send('request', pendingRequest)
    d.onRequest?.(pendingRequest)
    return true
  }

  async function onJobDone(job: Job) {
    if (job.kind === 'install') for (const [id, r] of Object.entries(job.results)) if (r === 'ok') registry.mark(id, 'app')
    if (job.kind === 'rollback') for (const [key, r] of Object.entries(job.results)) if (r === 'ok') versoes.usada(key)
    // O rescan também tira a versão guardada que ficou igual à em uso (atualização que não mudou nada).
    await rescan()
    d.onChanged?.()
    if (job.kind === 'install' || job.kind === 'update' || job.kind === 'rollback') checkUpdates({ refresh: false, keys: job.targets }).catch(() => undefined)
  }

  const jobs = createJobs({ exec, emit: (job) => send('job', job), openUrl: (url) => void d.openUrl(url), onDone: onJobDone })
  const ops = createOps({ ctx, claude, exec, trash: (p) => d.trash(p).catch(() => false), registry })

  async function refreshRemote() {
    if (process.env.SA_NO_NET) return
    const cat = await refreshCatalog(ctx, catalog, d.fetch)
    if (cat) {
      catalog = cat
      index = indexOf(catalog)
      send('catalog', catalog)
      await rescan()
    }
    const f = await refreshFeed(ctx, catalog.site, d.fetch, feed)
    if (f) {
      feed = f
      send('feed', feed)
    }
  }

  function scheduleChecks() {
    const s = settings.get()
    const stale = !s.lastCheck || Date.now() - Date.parse(s.lastCheck) > CHECK_EVERY
    if (s.autoCheck && stale && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => undefined)
    setInterval(() => {
      if (settings.get().autoCheck && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => undefined)
    }, CHECK_EVERY).unref?.()
    // O agente fica ligado por dias: catálogo, patrocínios e afiliados vêm de novo uma vez por dia.
    setInterval(() => void refreshRemote().catch(() => undefined), DIA).unref?.()
  }

  return {
    exec,
    claude,
    web,
    ops,
    versoes,
    jobs,
    send,
    rescan,
    pushState,
    stateForWindow,
    checkUpdates,
    detectHw,
    mostrarHw,
    refreshUsage,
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
    get feed() {
      return feed
    },
    get hw() {
      return comPlaca(hw)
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
      const tinha = !!pendingRequest
      pendingRequest = r
      // O pedido saiu (confirmado ou descartado): as outras janelas fecham o modal dele, para ninguém confirmar duas vezes.
      if (tinha && !r) send('request', null)
      // Parte dele foi atendida: as janelas recebem o que sobrou, e o que esperava não abre com os itens já feitos.
      else if (r) send('request', r)
    },
    entryByKey: (key: string) => lastScan?.entries.find((e) => e.key === key) || null,
  }
}
