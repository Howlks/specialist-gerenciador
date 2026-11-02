// Canais sa:* que a janela chama (ipcMain.handle). Os nomes e os tipos vêm de shared/api.ts.
import { type BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { isSetupCode, decodeCode } from '@specialist-agent/core/codes'
import { channel, type SaCalls } from '../shared/api'
import type { Lang, OpenTarget, Settings } from '../shared/types'
import type { Account } from './account/account'
import type { AppUpdate } from './app-update'
import type { Bridge } from './bridge'
import type { Controller } from './controller'
import { type Ctx, createEnv } from './env'
import { texts } from './lang'
import type { RegistryStore, SettingsStore } from './store'
import { openUrl } from './window'

interface IpcDeps {
  c: Controller
  ctx: Ctx
  settings: SettingsStore
  registry: RegistryStore
  bridge: Bridge
  appUpdate: AppUpdate
  account: Account
  lang: () => Lang
  autoLang: () => Lang
  window: () => BrowserWindow | null
  setTheme: (theme: Settings['theme']) => void
  applyBridge: () => Promise<number | null>
}

type Handlers = { [K in keyof SaCalls]: (...args: Parameters<SaCalls[K]>) => ReturnType<SaCalls[K]> | Awaited<ReturnType<SaCalls[K]>> }

export function registerIpc(d: IpcDeps) {
  const { c, ctx, settings, registry, account, appUpdate } = d
  const T = () => texts(d.lang())
  const opts = () => ({ lang: d.lang(), pc: c.hw?.pc || null })
  const paths = () => ({ base: ctx.base, claudeDir: ctx.claudeDir, home: ctx.home })

  const handlers: Handlers = {
    boot: async () => ({
      version: c.version(),
      os: ctx.os,
      lang: d.lang(),
      autoLang: d.autoLang(),
      settings: settings.get(),
      catalog: c.catalog,
      feed: c.feed,
      registry: registry.get(),
      state: c.stateForWindow(),
      hw: c.hw,
      usage: c.usage,
      jobs: c.jobs.list(),
      bridgePort: d.bridge.port,
      paths: paths(),
      request: c.pendingRequest,
      update: appUpdate.get(),
      account: account.get(),
    }),
    scan: async () => (await c.rescan(), c.stateForWindow()),
    check: async () => (await c.checkUpdates({ refresh: true }), c.stateForWindow()),
    plan: async (ids) => {
      const p = c.ops.installPlan(ids, c.catalog, c.index, opts())
      return { ...p, steps: p.steps.map(({ run: _run, ...s }) => s) }
    },
    install: async (ids) => {
      c.pendingRequest = null
      const p = c.ops.installPlan(ids, c.catalog, c.index, opts())
      const n = p.items.filter((i) => i.status !== 'skip').length
      return c.jobs.add({ kind: 'install', title: T().install(n), steps: p.steps, targets: p.items.map((i) => i.id) })
    },
    update: async (keys) => {
      const list = keys.map(c.entryByKey).filter((e) => !!e)
      const steps = list.flatMap((e) => c.ops.updateSteps(e, c.index.byId[e.itemId || ''] || null, opts()))
      if (!steps.length) return null
      const title = list.length === 1 ? T().update(list[0]!.name) : T().updateMany(list.length)
      return c.jobs.add({ kind: 'update', title, steps, targets: list.map((e) => e.key) })
    },
    toggle: async (key, on) => {
      const e = c.entryByKey(key)
      if (!e || !e.can.toggle) return null
      const steps = c.ops.toggleSteps(e, !!on, { lang: d.lang() })
      return c.jobs.add({ kind: on ? 'enable' : 'disable', title: on ? T().enable(e.name) : T().disable(e.name), steps, targets: [key] })
    },
    remove: async (key) => {
      const e = c.entryByKey(key)
      if (!e || !e.can.remove) return null
      return c.jobs.add({ kind: 'remove', title: T().remove(e.name), steps: c.ops.removeSteps(e, { lang: d.lang() }), targets: [key] })
    },
    cancel: async (id) => c.jobs.cancel(id),
    answer: async (id, value) => c.jobs.answer(id, value),
    clearJobs: async () => (c.jobs.clearFinished(), c.jobs.list()),
    usage: async (refresh) => (refresh || !c.usage ? c.refreshUsage() : c.usage),
    hw: async (refresh) => c.detectHw(!!refresh),
    details: async (key) => {
      const e = c.entryByKey(key)
      if (!e) return null
      if (e.source === 'plugin') return (await c.claude.details(e.id.split('@')[0] || '')) || null
      return e.tokens ? { tokens: e.tokens } : null
    },
    settings: async (patch) => {
      const before = settings.get()
      const s = settings.set(patch)
      if (patch.base !== undefined) ctx.base = s.base || createEnv({ home: ctx.home }).base
      if (patch.theme !== undefined) d.setTheme(s.theme)
      if (patch.bridge !== undefined && patch.bridge !== before.bridge) await d.applyBridge()
      if (patch.autoUpdate !== undefined) appUpdate.setAuto(s.autoUpdate)
      return { settings: s, lang: d.lang(), bridgePort: d.bridge.port, paths: paths() }
    },
    mark: async (id, on) => {
      if (!c.index.byId[id]) return null
      if (on) registry.mark(id, 'mark')
      else registry.unmark(id)
      await c.rescan()
      return registry.get()
    },
    open: async (target: OpenTarget) => {
      if ('url' in target) openUrl(target.url, ctx.os)
      else if ('path' in target) void shell.openPath(target.path)
      else if ('reveal' in target) shell.showItemInFolder(target.reveal)
      return true
    },
    copy: async (text) => (clipboard.writeText(String(text || '')), true),
    pickFolder: async () => {
      const win = d.window()
      const props: { properties: ('openDirectory' | 'createDirectory')[]; defaultPath: string } = { properties: ['openDirectory', 'createDirectory'], defaultPath: ctx.base }
      const r = win ? await dialog.showOpenDialog(win, props) : await dialog.showOpenDialog(props)
      return r.canceled ? null : r.filePaths[0] || null
    },
    decode: async (code) => (isSetupCode(code) ? decodeCode(code).filter((id) => c.index.byId[id]) : null),
    dismissRequest: async () => (c.pendingRequest = null),
    // Levar skills para a web: gera o .zip para enviar no Claude.ai e guarda a lista
    webList: async () => c.web.list(),
    webExport: async (key) => {
      const e = c.entryByKey(key)
      if (!e) return { ok: false, code: 'sem-item' }
      const r = c.web.exportar(e)
      if (r.ok) account.webSent(r.files.map((f) => f.name), e.itemId, true)
      return r
    },
    webForget: async (key) => {
      const before = c.web.get(key)
      const list = c.web.forget(key)
      if (before) account.webSent(before.files.map((f) => f.name), before.itemId, false)
      return list
    },
    updateCheck: async () => appUpdate.check(),
    updateDownload: async () => appUpdate.download(),
    updateInstall: async () => appUpdate.install(),
    accountLogin: async () => account.signIn(),
    accountCancel: async () => account.cancel(),
    accountLogout: async () => account.signOut(),
    accountSync: async () => account.sync(),
    accountErase: async () => account.erase(),
    accountDismiss: async (itemId) => account.dismiss(itemId),
  }

  for (const [name, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel(name as keyof SaCalls), (_e, ...args: unknown[]) => (fn as (...a: unknown[]) => unknown)(...args))
  }
}
