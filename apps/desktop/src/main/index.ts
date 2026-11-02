// Specialist Agent para Windows, Mac e Linux: gerenciador de pacotes de IA para o Claude Code.
import { BrowserWindow, Menu, Notification, app, net, safeStorage, shell } from 'electron'
import { hostname } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import icon from '../../build/icon.png?asset'
import { createAccount, type Account } from './account/account'
import { createCofre } from './account/cofre'
import { createLocalProfile } from './account/local'
import { createAppUpdate } from './app-update'
import { createBridge } from './bridge'
import { createController } from './controller'
import { PROTOCOL, linkFrom, parseDeepLink } from './deeplink'
import { createEnv } from './env'
import { buildPath, loginShellPath } from './exec'
import { registerIpc } from './ipc'
import { detectLang, resolveLang, texts } from './lang'
import { createRegistry, createSettings } from './store'
import { applyTheme, createWindow } from './window'

const HERE = dirname(fileURLToPath(import.meta.url))

// Pasta falsa para testes e demonstrações (SA_HOME). Sem ela, a pasta do usuário.
const ctx = createEnv({ home: process.env.SA_HOME || undefined })
if (process.env.SA_HOME) app.setPath('userData', join(process.env.SA_HOME, '.specialist-agent-app'))
const settings = createSettings(ctx)
if (settings.get().base) ctx.base = settings.get().base
const registry = createRegistry(ctx)

let win: BrowserWindow | null = null
let account: Account | null = null
const autoLang = () => detectLang({ languages: app.getPreferredSystemLanguages?.() || [app.getLocale()], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
const lang = () => resolveLang(settings.get().lang, autoLang())

const c = createController({
  ctx,
  here: HERE,
  settings,
  registry,
  lang,
  window: () => win,
  onChanged: () => {
    account?.refreshChosen()
    account?.syncSoon()
  },
})

const notify = (body: string) => {
  if (settings.get().notify && win && !win.isFocused() && Notification.isSupported()) new Notification({ title: 'Specialist Agent', body }).show()
}

const appUpdate = createAppUpdate({
  os: ctx.os,
  packaged: app.isPackaged,
  version: app.getVersion(),
  auto: () => settings.get().autoUpdate,
  appImage: !!process.env.APPIMAGE,
  store: !!process.windowsStore,
  arch: process.arch,
  fetchText: async (url) => {
    const r = await net.fetch(url, { signal: AbortSignal.timeout(15000) })
    return r.ok ? r.text() : null
  },
  openExternal: (url) => void shell.openExternal(url),
  emit: (s) => c.send('update', s),
  onReady: (v) => notify(texts(lang()).updateReady(v)),
})

// ---------- ponte com o site ----------

const bridge = createBridge({
  getInfo: () => ({ app: 'specialist-agent', versao: app.getVersion(), api: 1, idioma: lang() }),
  getState: () => ({
    instalados: c.entries.filter((e) => e.itemId).map((e) => ({ id: e.itemId, status: c.statusOf(e.key), ativo: e.enabled !== false, versao: e.version || null })),
    atualizadoEm: c.scannedAt,
  }),
  knownIds: () => new Set(Object.keys(c.index.byId)),
  onPlan: (ids) => c.handleRequest(ids, 'site'),
})

async function applyBridge() {
  if (settings.get().bridge && !process.env.SA_NO_BRIDGE) await bridge.start()
  else bridge.stop()
  return bridge.port
}

// Conta Google: o segredo e o client ID vêm do build; sem os dois, a conta fica escondida.
function createAccountService(): Account {
  const userData = app.getPath('userData')
  return createAccount({
    clientId: __SA_GOOGLE_CLIENT_ID__,
    clientSecret: __SA_GOOGLE_SECRET__,
    cofre: createCofre(join(userData, 'conta.bin'), safeStorage),
    local: createLocalProfile(userData),
    fetch: ((url: string, init?: RequestInit) => net.fetch(url, init)) as typeof fetch,
    openBrowser: (url) => shell.openExternal(url),
    lang,
    device: () => ({ nome: hostname(), os: ctx.os, app: app.getVersion(), entries: c.entries, pc: c.hw?.pc }),
    knownItem: (id) => !!c.index.byId[id],
    emit: (s) => c.send('account', s),
  })
}

function openWindow() {
  win = createWindow({ os: ctx.os, theme: settings.get().theme, here: HERE, icon })
  win.on('focus', () => account?.onFocus())
  win.on('closed', () => (win = null))
}

async function startup() {
  const login = await loginShellPath(ctx.os, process.env)
  c.exec.setPath(buildPath({ os: ctx.os, home: ctx.home, env: process.env, loginPath: login }))
  await c.rescan()
  c.detectHw().catch(() => undefined)
  c.refreshUsage().catch(() => undefined)
  await applyBridge()
  c.refreshRemote().catch(() => undefined)
  c.scheduleChecks()
  account?.start().catch(() => undefined)
  appUpdate.start()
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    const ids = parseDeepLink(linkFrom(argv) || '')
    if (ids) c.handleRequest(ids, 'link')
    else if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('open-url', (e, url) => {
    e.preventDefault()
    const ids = parseDeepLink(url)
    if (ids) c.handleRequest(ids, 'link')
  })
  if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [resolve(process.argv[1] || '.')])
  else app.setAsDefaultProtocolClient(PROTOCOL)

  if (ctx.os === 'win') app.setAppUserModelId('br.com.specialistagent.app')
  void app.whenReady().then(() => {
    if (ctx.os === 'mac') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
    else Menu.setApplicationMenu(null)
    applyTheme(null, settings.get().theme, ctx.os)
    account = createAccountService()
    registerIpc({ c, ctx, settings, registry, bridge, appUpdate, account, lang, autoLang, window: () => win, setTheme: (t) => applyTheme(win, t, ctx.os), applyBridge })
    const first = parseDeepLink(linkFrom(process.argv) || '')
    if (first) c.pendingRequest = { ids: first.filter((id) => c.index.byId[id]), from: 'link' }
    openWindow()
    startup().catch(() => undefined)
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) openWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (ctx.os !== 'mac') app.quit()
  })
  app.on('before-quit', () => {
    c.exec.killAll()
    bridge.stop()
    account?.stop()
  })
}
