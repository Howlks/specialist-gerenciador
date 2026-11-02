// O estado do app no processo principal: catálogo, o que está instalado, status, PC, uso e a fila.
import { Notification, type BrowserWindow, app, net, shell } from 'electron'
import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import type { SaEvent, SaEvents } from '../shared/api'
import type { Catalog, CatalogItem, Pack } from '../shared/catalog'
import type { Hardware, Job, Lang, PlanRequest, RequestOrigin, ScanState, StatusInfo, UsageByDays } from '../shared/types'
import { type FetchLike, indexCatalog, loadCatalog, loadFeed, refreshCatalog, refreshFeed } from './catalog'
import { createClaude } from './claude'
import type { Ctx } from './env'
import { createExec, pathKey } from './exec'
import { readJson, writeJson } from './files'
import { createJobs } from './jobs'
import { texts } from './lang'
import { createOps } from './ops'
import { type ScanResult, createScanner } from './scanner'
import { S, createUpdater } from './status'
import type { RegistryStore, SettingsStore } from './store'
import { createWeb } from './web'

const CHECK_EVERY = 6 * 3600e3
/** Dentro do .asar o Node não abre threads: os workers vão desempacotados. */
const unpacked = (p: string) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1')
const netFetch: FetchLike = (url, init) => net.fetch(url, init)

/** Índice do catálogo com os itens completos (os da janela). */
interface AppIndex {
  byId: Record<string, CatalogItem>
  packById: Record<string, Pack>
}
const indexOf = (cat: Catalog) => indexCatalog(cat) as AppIndex

interface Deps {
  ctx: Ctx
  here: string
  settings: SettingsStore
  registry: RegistryStore
  lang: () => Lang
  window: () => BrowserWindow | null
  /** Depois de cada tarefa que mexe no que está instalado (para sincronizar a conta). */
  onChanged?: () => void
}

export type Controller = ReturnType<typeof createController>

export function createController(d: Deps) {
  const { ctx, settings, registry } = d
  const exec = createExec({ os: ctx.os, env: process.env, home: ctx.home })
  const claude = createClaude(ctx, exec)
  const scanner = createScanner(ctx, { claude, exec })
  const checker = createUpdater({ claude, exec })
  const web = createWeb(ctx)
  const T = () => texts(d.lang())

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
    const win = d.window()
    if (win && !win.isDestroyed()) win.webContents.send('sa:' + channel, data)
  }

  const stateForWindow = (): ScanState => ({
    entries: lastScan?.entries || [],
    statuses,
    scannedAt: lastScan?.scannedAt || null,
    claudeCli: lastScan ? lastScan.claudeCli : null,
    checking,
    lastCheck: settings.get().lastCheck,
  })
  const pushState = () => send('state', stateForWindow())

  async function rescan() {
    lastScan = await scanner.scan(catalog, registry.get())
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

  function runWorker<T>(file: string, data: unknown, onMessage: (m: unknown) => T | null | undefined): Promise<T | null> {
    return new Promise((resolve) => {
      let w: Worker
      try {
        w = new Worker(unpacked(join(d.here, file)), { workerData: data })
      } catch {
        return resolve(null)
      }
      let result: T | null = null
      w.on('message', (m) => (result = onMessage(m) ?? result))
      w.on('error', () => resolve(result))
      w.on('exit', () => resolve(result))
    })
  }

  async function detectHw(refresh = false) {
    if (hw && !refresh) return hw
    hw = await runWorker<Hardware>('hw-worker.mjs', { os: ctx.os, path: exec.path, pathKey: pathKey(process.env) }, (m) => m as Hardware)
    send('hw', hw)
    return hw
  }

  async function refreshUsage() {
    const r = await runWorker<UsageByDays>('usage-worker.mjs', { ctx: { projectsDir: ctx.projectsDir, usageFile: ctx.usageFile } }, (m) => {
      const msg = m as { type: string; done?: number; total?: number; totals?: UsageByDays }
      if (msg.type === 'progress') send('progress', { kind: 'usage', done: msg.done || 0, total: msg.total || 0 })
      return msg.type === 'done' ? msg.totals : null
    })
    if (r) {
      usage = r
      send('usage', usage)
      pushState()
    }
    return usage
  }

  /** Pedido vindo do site ou de um link specialist-agent:// */
  function handleRequest(ids: string[], from: RequestOrigin = 'link') {
    const known = ids.filter((id) => index.byId[id])
    if (!known.length) return
    pendingRequest = { ids: known, from }
    const win = d.window()
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    send('request', pendingRequest)
  }

  async function onJobDone(job: Job) {
    if (job.kind === 'install') for (const [id, r] of Object.entries(job.results)) if (r === 'ok') registry.mark(id, 'app')
    const win = d.window()
    if (settings.get().notify && win && !win.isFocused() && Notification.isSupported()) {
      const t = T()
      const body = job.state === 'done' ? t.notifyDone(job.title) : job.state === 'manual' ? t.notifyManual(job.title) : job.state === 'error' ? t.notifyError(job.title) : null
      if (body) new Notification({ title: 'Specialist Agent', body }).show()
    }
    await rescan()
    d.onChanged?.()
    if (job.kind === 'install' || job.kind === 'update') checkUpdates({ refresh: false, keys: job.targets }).catch(() => undefined)
  }

  const jobs = createJobs({ exec, emit: (job) => send('job', job), openUrl: (url) => void shell.openExternal(url), onDone: onJobDone })
  const ops = createOps({ ctx, claude, exec, trash: (p) => shell.trashItem(p).then(() => true, () => false), registry })

  async function refreshRemote() {
    if (process.env.SA_NO_NET) return
    const cat = await refreshCatalog(ctx, catalog, netFetch)
    if (cat) {
      catalog = cat
      index = indexOf(catalog)
      send('catalog', catalog)
      await rescan()
    }
    const f = await refreshFeed(ctx, catalog.site, netFetch)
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
    }, CHECK_EVERY)
  }

  return {
    exec,
    claude,
    web,
    ops,
    jobs,
    send,
    rescan,
    pushState,
    stateForWindow,
    checkUpdates,
    detectHw,
    refreshUsage,
    handleRequest,
    refreshRemote,
    scheduleChecks,
    version: () => app.getVersion(),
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
      return hw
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
    get pendingRequest() {
      return pendingRequest
    },
    set pendingRequest(r: PlanRequest | null) {
      pendingRequest = r
    },
    entryByKey: (key: string) => lastScan?.entries.find((e) => e.key === key) || null,
  }
}
