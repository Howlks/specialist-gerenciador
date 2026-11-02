// Specialist Agent para Windows, Mac e Linux: gerenciador de pacotes de IA para o Claude Code.
import { app, BrowserWindow, ipcMain, shell, Notification, clipboard, dialog, Menu, nativeTheme, net } from 'electron'
import { Worker } from 'node:worker_threads'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEnv } from './env.mjs'
import { createExec, loginShellPath, buildPath, pathKey } from './exec.mjs'
import { createClaude } from './claude.mjs'
import { loadCatalog, refreshCatalog, loadFeed, refreshFeed, indexCatalog } from './catalog.mjs'
import { createScanner } from './scanner.mjs'
import { createUpdater, S } from './updates.mjs'
import { createJobs } from './jobs.mjs'
import { createOps } from './ops.mjs'
import { createBridge } from './bridge.mjs'
import { createSettings, createRegistry } from './store.mjs'
import { detectLang, resolveLang, texts } from './lang.mjs'
import { decodeCode, isSetupCode } from '../../core/cli/codes.mjs'
import { readJson, writeJson } from './files.mjs'
import { createWeb } from './web.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const unpacked = (p) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1')
const PROTOCOL = 'specialist-agent'
const CHECK_EVERY = 6 * 3600e3

// Pasta falsa para testes e demonstrações (SA_HOME). Sem ela, a pasta do usuário.
const ctx = createEnv({ home: process.env.SA_HOME || undefined })
const settings = createSettings(ctx)
if (settings.get().base) ctx.base = settings.get().base
const registry = createRegistry(ctx)
const exec = createExec({ os: ctx.os, env: process.env, home: ctx.home })
const claude = createClaude(ctx, exec)
const scanner = createScanner(ctx, { claude, exec })
const updater = createUpdater({ claude, exec })
const web = createWeb(ctx)

let win = null
let catalog = loadCatalog(ctx).cat
let index = indexCatalog(catalog)
let feed = loadFeed(ctx)
let lastScan = null
let statuses = readJson(ctx.statusFile, {})?.items || {}
let hw = null
let usage = null
let checking = false
let pendingRequest = null

const autoLang = () => detectLang({ languages: app.getPreferredSystemLanguages?.() || [app.getLocale()], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
const lang = () => resolveLang(settings.get().lang, autoLang())
const T = () => texts(lang())
const send = (channel, data) => {
  if (win && !win.isDestroyed()) win.webContents.send('sa:' + channel, data)
}

function openUrl(url) {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' || u.protocol === 'http:' || (ctx.os === 'win' && u.href === 'ms-settings:appsfeatures')) shell.openExternal(u.href)
  } catch {}
}

const ops = createOps({ ctx, claude, exec, trash: async (p) => shell.trashItem(p).then(() => true, () => false), registry })

const jobs = createJobs({
  exec,
  emit: (job) => send('job', job),
  openUrl,
  onDone: async (job) => {
    if (job.kind === 'install') for (const [id, r] of Object.entries(job.results)) if (r === 'ok') registry.mark(id, 'app')
    if (settings.get().notify && win && !win.isFocused() && Notification.isSupported()) {
      const t = T()
      const body = job.state === 'done' ? t.notifyDone(job.title) : job.state === 'manual' ? t.notifyManual(job.title) : job.state === 'error' ? t.notifyError(job.title) : null
      if (body) new Notification({ title: 'Specialist Agent', body }).show()
    }
    await rescan()
    if (job.kind === 'install' || job.kind === 'update') checkUpdates({ refresh: false, keys: job.targets }).catch(() => {})
  },
})

// ---------- estado ----------

async function rescan() {
  lastScan = await scanner.scan(catalog, registry.get())
  pushState()
  return lastScan
}

function pushState() {
  send('state', stateForWindow())
}

function stateForWindow() {
  const entries = lastScan ? lastScan.entries : []
  return {
    entries,
    statuses,
    scannedAt: lastScan?.scannedAt || null,
    claudeCli: lastScan ? lastScan.claudeCli : null,
    checking,
    lastCheck: settings.get().lastCheck,
  }
}

async function checkUpdates({ refresh = true, keys = null } = {}) {
  if (checking || !lastScan) return statuses
  checking = true
  pushState()
  try {
    const list = keys ? lastScan.entries.filter((e) => keys.includes(e.key) || keys.includes(e.itemId)) : lastScan.entries
    const res = await updater.check(list, catalog, { refresh, onProgress: (p) => send('progress', { kind: 'check', ...p }) })
    statuses = keys ? { ...statuses, ...res } : res
    if (!keys) settings.set({ lastCheck: new Date().toISOString() })
    try {
      writeJson(ctx.statusFile, { versao: 1, items: statuses })
    } catch {}
  } finally {
    checking = false
    pushState()
  }
  return statuses
}

function runWorker(file, data, onMessage) {
  return new Promise((resolveP) => {
    let w
    try {
      w = new Worker(unpacked(join(HERE, file)), { workerData: data })
    } catch {
      return resolveP(null)
    }
    let result = null
    w.on('message', (m) => {
      result = onMessage(m) ?? result
    })
    w.on('error', () => resolveP(result))
    w.on('exit', () => resolveP(result))
  })
}

async function detectHw(refresh = false) {
  if (hw && !refresh) return hw
  hw = await runWorker('hw-worker.mjs', { os: ctx.os, path: exec.path, pathKey: pathKey(process.env) }, (m) => m)
  send('hw', hw)
  return hw
}

async function refreshUsage() {
  const plain = { ...ctx, env: {} }
  const r = await runWorker('usage-worker.mjs', { ctx: plain }, (m) => {
    if (m.type === 'progress') send('progress', { kind: 'usage', done: m.done, total: m.total })
    return m.type === 'done' ? m.totals : null
  })
  if (r) {
    usage = r
    send('usage', usage)
    pushState()
  }
  return usage
}

// Pedido vindo do site ou de um link specialist-agent://
function handleRequest(ids, from = 'link') {
  const known = ids.filter((id) => index.byId[id])
  if (!known.length) return
  pendingRequest = { ids: known, from }
  if (win) {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    send('request', pendingRequest)
  }
}

export function parseDeepLink(url) {
  try {
    const u = new URL(url)
    if (u.protocol !== PROTOCOL + ':') return null
    const where = (u.hostname || '') + u.pathname
    if (/^install\/?$/.test(where)) return (u.searchParams.get('ids') || '').split(',').map((s) => s.trim()).filter(Boolean)
    const m = /^setup\/(.+)$/.exec(where)
    if (m && isSetupCode(decodeURIComponent(m[1]))) return decodeCode(decodeURIComponent(m[1]))
  } catch {}
  return null
}

const linkFrom = (argv) => argv.find((a) => typeof a === 'string' && a.startsWith(PROTOCOL + '://'))

// ---------- ponte com o site ----------

const bridge = createBridge({
  getInfo: () => ({ app: 'specialist-agent', versao: app.getVersion(), api: 1, idioma: lang() }),
  getState: () => ({
    instalados: (lastScan?.entries || [])
      .filter((e) => e.itemId)
      .map((e) => ({ id: e.itemId, status: statuses[e.key]?.status || S.UNKNOWN, ativo: e.enabled !== false, versao: e.version || null })),
    atualizadoEm: lastScan?.scannedAt || null,
  }),
  knownIds: () => new Set(Object.keys(index.byId)),
  onPlan: (ids) => handleRequest(ids, 'site'),
})

async function applyBridge() {
  if (settings.get().bridge && !process.env.SA_NO_BRIDGE) await bridge.start()
  else bridge.stop()
  return bridge.port
}

// ---------- janela ----------

function themeColors() {
  const t = settings.get().theme
  const dark = t === 'dark' || (t === 'auto' && nativeTheme.shouldUseDarkColors)
  return dark ? { bg: '#121417', fg: '#e8eaed' } : { bg: '#f3f3f0', fg: '#17191c' }
}

function createWindow() {
  const c = themeColors()
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: 'Specialist Agent',
    backgroundColor: c.bg,
    icon: ctx.os === 'linux' ? join(HERE, '..', 'renderer', 'icon.png') : undefined,
    titleBarStyle: ctx.os === 'mac' ? 'hiddenInset' : ctx.os === 'win' ? 'hidden' : 'default',
    titleBarOverlay: ctx.os === 'win' ? { color: c.bg, symbolColor: c.fg, height: 44 } : undefined,
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: { preload: join(HERE, '..', 'preload', 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  win.setMenuBarVisibility(false)
  win.webContents.setWindowOpenHandler(({ url }) => {
    openUrl(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) {
      e.preventDefault()
      openUrl(url)
    }
  })
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => (win = null))
  win.loadFile(join(HERE, '..', 'renderer', 'index.html'))
}

function setTheme(t) {
  if (win && ctx.os === 'win') {
    const c = themeColors()
    try {
      win.setTitleBarOverlay({ color: c.bg, symbolColor: c.fg })
    } catch {}
  }
  nativeTheme.themeSource = t === 'auto' ? 'system' : t
}

// ---------- IPC ----------

function entryByKey(key) {
  return lastScan?.entries.find((e) => e.key === key) || null
}

function registerIpc() {
  const handle = (name, fn) => ipcMain.handle('sa:' + name, (_e, ...args) => fn(...args))

  handle('boot', async () => ({
    version: app.getVersion(),
    os: ctx.os,
    lang: lang(),
    autoLang: autoLang(),
    settings: settings.get(),
    catalog,
    feed,
    registry: registry.get(),
    state: stateForWindow(),
    hw,
    usage,
    jobs: jobs.list(),
    bridgePort: bridge.port,
    paths: { base: ctx.base, claudeDir: ctx.claudeDir, home: ctx.home },
    request: pendingRequest,
  }))
  handle('scan', async () => (await rescan(), stateForWindow()))
  handle('check', async () => (await checkUpdates({ refresh: true }), stateForWindow()))
  handle('plan', async (ids) => {
    const p = ops.installPlan(ids, catalog, index, { lang: lang(), pc: hw?.pc || null })
    return { ...p, steps: p.steps.map(({ run, ...s }) => s) }
  })
  handle('install', async (ids) => {
    pendingRequest = null
    const p = ops.installPlan(ids, catalog, index, { lang: lang(), pc: hw?.pc || null })
    const n = p.items.filter((i) => i.status !== 'skip').length
    return jobs.add({ kind: 'install', title: T().install(n), steps: p.steps, targets: p.items.map((i) => i.id) })
  })
  handle('update', async (keys) => {
    const list = keys.map(entryByKey).filter(Boolean)
    const steps = list.flatMap((e) => ops.updateSteps(e, index.byId[e.itemId], { lang: lang(), pc: hw?.pc || null }))
    if (!steps.length) return null
    const title = list.length === 1 ? T().update(list[0].name) : T().updateMany(list.length)
    return jobs.add({ kind: 'update', title, steps, targets: list.map((e) => e.key) })
  })
  handle('toggle', async (key, on) => {
    const e = entryByKey(key)
    if (!e || !e.can.toggle) return null
    const steps = ops.toggleSteps(e, !!on, { lang: lang() })
    return jobs.add({ kind: on ? 'enable' : 'disable', title: on ? T().enable(e.name) : T().disable(e.name), steps, targets: [key] })
  })
  handle('remove', async (key) => {
    const e = entryByKey(key)
    if (!e || !e.can.remove) return null
    return jobs.add({ kind: 'remove', title: T().remove(e.name), steps: ops.removeSteps(e, index.byId[e.itemId], { lang: lang() }), targets: [key] })
  })
  handle('cancel', async (id) => jobs.cancel(id))
  handle('answer', async (id, value) => jobs.answer(id, value))
  handle('clearJobs', async () => (jobs.clearFinished(), jobs.list()))
  handle('usage', async (refresh) => (refresh || !usage ? refreshUsage() : usage))
  handle('hw', async (refresh) => detectHw(!!refresh))
  handle('details', async (key) => {
    const e = entryByKey(key)
    if (!e) return null
    if (e.source === 'plugin') return (await claude.details(e.id.split('@')[0])) || null
    return e.tokens ? { tokens: e.tokens } : null
  })
  handle('settings', async (patch) => {
    const before = settings.get()
    const s = settings.set(patch)
    if (patch.base !== undefined) ctx.base = s.base || createEnv({ home: ctx.home }).base
    if (patch.theme !== undefined) setTheme(s.theme)
    if (patch.bridge !== undefined && patch.bridge !== before.bridge) await applyBridge()
    return { settings: s, lang: lang(), bridgePort: bridge.port, paths: { base: ctx.base, claudeDir: ctx.claudeDir, home: ctx.home } }
  })
  handle('mark', async (id, on) => {
    if (!index.byId[id]) return null
    on ? registry.mark(id, 'mark') : registry.unmark(id)
    await rescan()
    return registry.get()
  })
  handle('open', async (target) => {
    if (target?.url) openUrl(target.url)
    else if (target?.path) shell.openPath(target.path)
    else if (target?.reveal) shell.showItemInFolder(target.reveal)
    return true
  })
  handle('copy', async (text) => (clipboard.writeText(String(text || '')), true))
  handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: ctx.base })
    return r.canceled ? null : r.filePaths[0]
  })
  handle('decode', async (code) => (isSetupCode(code) ? decodeCode(code).filter((id) => index.byId[id]) : null))
  handle('dismissRequest', async () => (pendingRequest = null))
  // Levar skills para a web: gera o .zip para enviar no Claude.ai e guarda a lista
  handle('webList', async () => web.list())
  handle('webExport', async (key) => {
    const e = entryByKey(key)
    return e ? web.exportar(e) : { ok: false, code: 'sem-item' }
  })
  handle('webForget', async (key) => web.forget(key))
}

// ---------- início ----------

async function refreshRemote() {
  if (process.env.SA_NO_NET) return
  const fetchImpl = (url, opts) => net.fetch(url, opts)
  const cat = await refreshCatalog(ctx, catalog, fetchImpl)
  if (cat) {
    catalog = cat
    index = indexCatalog(catalog)
    send('catalog', catalog)
    await rescan()
  }
  const f = await refreshFeed(ctx, catalog.site, fetchImpl)
  if (f) {
    feed = f
    send('feed', feed)
  }
}

async function startup() {
  const login = await loginShellPath(ctx.os, process.env)
  exec.setPath(buildPath({ os: ctx.os, home: ctx.home, env: process.env, loginPath: login }))
  await rescan()
  detectHw().catch(() => {})
  refreshUsage().catch(() => {})
  await applyBridge()
  refreshRemote().catch(() => {})
  const s = settings.get()
  const stale = !s.lastCheck || Date.now() - Date.parse(s.lastCheck) > CHECK_EVERY
  if (s.autoCheck && stale && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => {})
  setInterval(() => {
    if (settings.get().autoCheck && !process.env.SA_NO_NET) checkUpdates({ refresh: true }).catch(() => {})
  }, CHECK_EVERY)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    const ids = parseDeepLink(linkFrom(argv) || '')
    if (ids) handleRequest(ids, 'link')
    else if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('open-url', (e, url) => {
    e.preventDefault()
    const ids = parseDeepLink(url)
    if (ids) handleRequest(ids, 'link')
  })
  if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [resolve(process.argv[1])])
  else app.setAsDefaultProtocolClient(PROTOCOL)

  if (ctx.os === 'win') app.setAppUserModelId('br.com.specialistagent.app')
  app.whenReady().then(() => {
    if (ctx.os === 'mac') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
    else Menu.setApplicationMenu(null)
    setTheme(settings.get().theme)
    registerIpc()
    const first = parseDeepLink(linkFrom(process.argv) || '')
    if (first) pendingRequest = { ids: first.filter((id) => index.byId[id]), from: 'link' }
    createWindow()
    startup().catch(() => {})
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (ctx.os !== 'mac') app.quit()
  })
  app.on('before-quit', () => {
    exec.killAll()
    bridge.stop()
  })
}
