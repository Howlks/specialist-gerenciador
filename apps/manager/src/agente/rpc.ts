// What the window can ask the agent. The names and types come from shared/api.ts.
// The arguments arrive over the local network, so each one is checked before use.
import { AsyncLocalStorage } from 'node:async_hooks'
import { planHasAdvanced } from '@specialist-agent/core/catalog'
import { decodeCode, isSetupCode } from '@specialist-agent/core/codes'
import type { SaCalls } from '../shared/api.ts'
import type { BootData, Entry, Lang, OpenTarget, RequestAction, Settings } from '../shared/types.ts'
import type { Account } from './account/account.ts'
import type { Atualizacao } from './atualizacao.ts'
import type { FetchLike } from './catalog.ts'
import type { Controller } from './controller.ts'
import { type Ctx, createEnv } from './env.ts'
import { emOperacao } from './files.ts'
import { texts } from './lang.ts'
import type { ContextoChamada } from './servidor.ts'
import type { Sistema } from './sistema.ts'
import { type RegistryStore, type SettingsStore, soAjustesValidos } from './store.ts'
import { avisoNaoGravado, novidades, passosVoltar } from './versoes.ts'

interface RpcDeps {
  c: Controller
  ctx: Ctx
  settings: SettingsStore
  registry: RegistryStore
  atualizacao: Atualizacao
  account: Account
  sistema: Sistema
  /** For the version notes on GitHub. */
  fetch?: FetchLike
  /** Language of the system or of the browser that called. */
  autoLang: (ctx?: ContextoChamada) => Lang
}

type Handlers = { [K in keyof SaCalls]: (...args: Parameters<SaCalls[K]>) => ReturnType<SaCalls[K]> | Awaited<ReturnType<SaCalls[K]>> }

export class ErroArgumento extends Error {
  constructor(message?: string) {
    super(message)
    // The server recognizes it by name (responds 400) without importing this file.
    this.name = 'ErroArgumento'
  }
}

/**
 * A change requested without the window key: becomes a pending request, which the real window shows for the user
 * to confirm. The call responds 403 "confirmar".
 */
export class PrecisaConfirmar extends Error {
  /** The request really was stored for the window to show (false: the user needs to redo it in the window with the key). */
  readonly guardado: boolean
  constructor(guardado = false) {
    super('confirmar')
    this.name = 'PrecisaConfirmar'
    this.guardado = guardado
  }
}

const texto = (v: unknown, max = 500): string => {
  if (typeof v !== 'string' || v.length > max) throw new ErroArgumento('texto')
  return v
}
const lista = (v: unknown, max = 200): string[] => {
  if (!Array.isArray(v) || v.length > max) throw new ErroArgumento('lista')
  return v.map((x) => texto(x, 200))
}
const sim = (v: unknown) => v === true

/** What the window can change (`lastCheck` belongs only to the agent). */
const DA_JANELA: (keyof Settings)[] = ['lang', 'theme', 'base', 'autoCheck', 'notify', 'autoUpdate', 'placa']

/** Lets through only known settings with valid values. */
export const ajustesValidos = (patch: unknown): Partial<Settings> => soAjustesValidos(patch, DA_JANELA)

export function alvoValido(t: unknown): OpenTarget {
  const o = (t || {}) as Record<string, unknown>
  if (typeof o.url === 'string') return { url: texto(o.url, 2000) }
  if (typeof o.path === 'string') return { path: texto(o.path, 2000) }
  if (typeof o.reveal === 'string') return { reveal: texto(o.reveal, 2000) }
  throw new ErroArgumento('alvo')
}

export function criarRpc(d: RpcDeps) {
  const { c, ctx, settings, registry, account, atualizacao } = d
  // The context of each call lives only inside it: after an await, the language and the window key are still
  // its own, even with another call running at the same time.
  const contexto = new AsyncLocalStorage<ContextoChamada>()
  const chamada = {
    get atual(): ContextoChamada | undefined {
      return contexto.getStore()
    },
  }
  const lang = (): Lang => {
    const s = settings.get().lang
    return s === 'pt' || s === 'en' ? s : d.autoLang(chamada.atual)
  }
  const T = () => texts(lang())
  const opts = () => ({ lang: lang(), pc: c.hw?.pc || null })
  const paths = () => ({ base: ctx.base, claudeDir: ctx.claudeDir, home: ctx.home })

  /** Runs only with the window key. Without it, stores the request for the window to show and refuses the call. */
  function naJanela(acao: RequestAction | null, ids: string[] = []) {
    if (chamada.atual?.confirmado) return
    const guardado = !!acao && ids.length > 0 && c.handleRequest(ids, 'link', acao) === true
    throw new PrecisaConfirmar(guardado)
  }
  const itensDe = (keys: string[]) => [...new Set(keys.map((k) => c.entryByKey(k)?.itemId).filter((x): x is string => !!x))]

  const handlers: Handlers = {
    boot: async (): Promise<BootData> => ({
      version: c.version(),
      os: ctx.os,
      lang: lang(),
      autoLang: d.autoLang(chamada.atual),
      settings: settings.get(),
      catalog: c.catalog,
      feed: c.feed,
      registry: registry.get(),
      state: c.stateForWindow(),
      hw: c.hw,
      usage: c.usage,
      jobs: c.jobs.list(),
      paths: paths(),
      request: c.pendingRequest,
      update: atualizacao.get(),
      account: account.get(),
    }),
    scan: async () => (await c.rescan(), c.stateForWindow()),
    check: async () => (await c.checkUpdates({ refresh: true }), c.stateForWindow()),
    plan: async (ids) => {
      const p = c.ops.installPlan(lista(ids), c.catalog, c.index, opts())
      return { ...p, steps: p.steps.map(({ run: _run, ...s }) => s) }
    },
    install: async (ids, liAvisos) => {
      naJanela('install', lista(ids))
      const p = c.ops.installPlan(lista(ids), c.catalog, c.index, opts())
      // A plan with an advanced-use item or pack only runs with the read-the-warnings check from the plan box.
      const ativos = p.items.filter((i) => i.status !== 'skip').map((i) => i.id)
      if (!sim(liAvisos) && planHasAdvanced(p.items.map((i) => i.id), ativos, c.index.byId, c.catalog?.pacotes || [])) throw new ErroArgumento('avisos')
      atendeu('install', lista(ids))
      const n = p.items.filter((i) => i.status !== 'skip').length
      return c.jobs.add({ kind: 'install', title: T().install(n), steps: p.steps, targets: p.items.map((i) => i.id) })
    },
    update: async (keys) => {
      naJanela('update', itensDe(lista(keys)))
      atendeu('update', itensDe(lista(keys)))
      // As in toggle and remove: without the permission (skill without a remote, builtin plugin), nothing enters the queue.
      const list = lista(keys)
        .map(c.entryByKey)
        .filter((e): e is Entry => !!e && e.can.update)
      const steps = list.flatMap((e) => c.ops.updateSteps(e, c.index.byId[e.itemId || ''] || null, opts()))
      if (!steps.length) return null
      // Stores the version in use of each one (and the plan's SA- code) for "Voltar versão". If it was not saved, the job starts with the warning.
      await c.versoes.antesDeAtualizar(list, c.index.byId)
      const title = list.length === 1 ? T().update(list[0]!.name) : T().updateMany(list.length)
      return c.jobs.add({ kind: 'update', title, steps: [...avisoNaoGravado(c.versoes.naoGravado(), T()), ...steps], targets: list.map((e) => e.key) })
    },
    toggle: async (key, on) => {
      const e = c.entryByKey(texto(key))
      if (!e || !e.can.toggle) return null
      const ligar = sim(on)
      naJanela(ligar ? 'enable' : 'disable', itensDe([e.key]))
      atendeu(ligar ? 'enable' : 'disable', itensDe([e.key]))
      const steps = c.ops.toggleSteps(e, ligar, { lang: lang() })
      return c.jobs.add({ kind: ligar ? 'enable' : 'disable', title: ligar ? T().enable(e.name) : T().disable(e.name), steps, targets: [e.key] })
    },
    remove: async (key) => {
      const e = c.entryByKey(texto(key))
      if (!e || !e.can.remove) return null
      naJanela('remove', itensDe([e.key]))
      atendeu('remove', itensDe([e.key]))
      return c.jobs.add({ kind: 'remove', title: T().remove(e.name), steps: c.ops.removeSteps(e, { lang: lang() }), targets: [e.key] })
    },
    rollback: async (key) => {
      const e = c.entryByKey(texto(key))
      const v = e ? c.versoes.anterior(e.key) : null
      if (!e || !v) return null
      naJanela('rollback', [e.key])
      atendeu('rollback', [e.key])
      const steps = passosVoltar(v, e, T())
      if (!steps.length) return null
      return c.jobs.add({ kind: 'rollback', title: T().rollback(e.name), steps, targets: [e.key] })
    },
    ignoreVersion: async (key, version) => {
      naJanela(null)
      const k = texto(key)
      if (!c.entryByKey(k)) throw new ErroArgumento('chave')
      const v = version === null ? null : texto(version, 64)
      if (v !== null && !/^[\w.+-]{1,64}$/.test(v)) throw new ErroArgumento('versao')
      c.versoes.ignorar(k, v)
      c.pushState()
      return c.stateForWindow()
    },
    changelog: async (key) => {
      const e = c.entryByKey(texto(key))
      if (!e) return null
      const f = process.env.SA_NO_NET ? undefined : d.fetch
      return novidades(e, c.index.byId[e.itemId || ''] || null, c.statusInfo(e.key), c.versoes.anterior(e.key), f, lang())
    },
    // Everything that changes something (even metadata and the job list) only runs through the window with the key: the cookie and the Bearer only read.
    cancel: async (id) => (naJanela(null), c.jobs.cancel(texto(id))),
    // Accepting a marketplace command is also a change: only through the window.
    answer: async (id, value) => (naJanela(null), c.jobs.answer(texto(id), value === null ? null : texto(value, 2000))),
    // The other windows also remove the finished jobs: the new list goes to all of them through the `jobs` event.
    clearJobs: async () => {
      naJanela(null)
      c.jobs.clearFinished()
      const lista = c.jobs.list()
      c.send('jobs', lista)
      return lista
    },
    usage: async (refresh) => (sim(refresh) || !c.usage ? c.refreshUsage() : c.usage),
    hw: async (refresh) => c.detectHw(sim(refresh)),
    details: async (key) => {
      const e = c.entryByKey(texto(key))
      if (!e) return null
      if (e.source === 'plugin') return (await c.claude.details(e.id.split('@')[0] || '')) || null
      return e.tokens ? { tokens: e.tokens } : null
    },
    settings: async (patch) => {
      // Every setting changes what the agent does (the base folder changes where installs go): only through the window.
      naJanela(null)
      const valido = ajustesValidos(patch)
      const s = settings.set(valido)
      if (valido.base !== undefined) {
        const antiga = ctx.base
        ctx.base = s.base || createEnv({ home: ctx.home }).base
        // Nothing is moved: the folders of the old base leave the list now, not on the next scan. What the app installed in them
        // loses the app's mark; otherwise it would come back as "já tenho", without the folder and with no way to remove it.
        if (ctx.base !== antiga) for (const e of c.entries) if (e.source === 'folder' && e.itemId && registry.get().items[e.itemId]?.via === 'app') registry.unmark(e.itemId)
        await c.rescan()
        // The free disk in My PC is that of the base folder: another folder may be on another disk.
        c.detectHw(true).catch(() => undefined)
      }
      if (valido.placa !== undefined) c.mostrarHw()
      if (valido.autoUpdate !== undefined) atualizacao.setAuto(s.autoUpdate)
      return { settings: s, lang: lang(), paths: paths() }
    },
    mark: async (id, on) => {
      naJanela(null)
      const item = texto(id, 200)
      if (!c.index.byId[item]) return null
      if (sim(on)) registry.mark(item, 'mark')
      else registry.unmark(item)
      await c.rescan()
      return registry.get()
    },
    open: async (target) => {
      naJanela(null)
      const t = alvoValido(target)
      if ('url' in t) return d.sistema.abrirUrl(t.url)
      if ('path' in t) return d.sistema.abrirPasta(t.path)
      return d.sistema.revelar(t.reveal)
    },
    // Copying belongs to the window itself (browser clipboard).
    copy: async () => false,
    pickFolder: async () => (naJanela(null), d.sistema.escolherPasta(ctx.base, T().pickFolder)),
    decode: async (code) => {
      const t = texto(code, 2000)
      return isSetupCode(t) ? decodeCode(t).filter((id) => c.index.byId[id]) : null
    },
    dismissRequest: async () => (c.pendingRequest = null),
    // Taking skills to the web: generates the .zip to upload on Claude.ai and keeps the list
    webList: async () => c.web.list(),
    webExport: async (key) => {
      naJanela(null)
      const e = c.entryByKey(texto(key))
      if (!e) return { ok: false, code: 'sem-item' }
      const r = c.web.exportar(e)
      if (r.ok) account.webSent(r.files.map((f) => `${e.key}/${f.name}`), e.itemId, true)
      return r
    },
    webForget: async (key) => {
      naJanela(null)
      const k = texto(key)
      const before = c.web.get(k)
      const list = c.web.forget(k)
      if (before) account.webSent(before.files.map((f) => `${before.key}/${f.name}`), before.itemId, false)
      return list
    },
    updateCheck: async () => atualizacao.check(),
    updateDownload: async () => atualizacao.download(),
    updateInstall: async () => (naJanela(null), atualizacao.install()),
    accountLogin: async () => (naJanela(null), account.signIn()),
    accountCancel: async () => account.cancel(),
    accountLogout: async () => (naJanela(null), account.signOut()),
    accountSync: async () => account.sync(),
    accountFocus: async () => (account.onFocus(), account.get()),
    accountErase: async () => (naJanela(null), account.erase()),
    accountDismiss: async (itemId) => (naJanela(null), account.dismiss(texto(itemId, 200))),
  }

  const metodos = new Set(Object.keys(handlers))

  /**
   * Confirmed by the window, the job handles the items of the pending request with the same action: they leave the request. With no item
   * left, the request goes away; with leftovers, the rest stays pending (and the windows receive the rest). A job for another
   * item or another action does not touch it.
   */
  function atendeu(acao: RequestAction, ids: string[]) {
    const p = c.pendingRequest
    if (!p || (p.action || 'install') !== acao) return
    const resto = p.ids.filter((id) => !ids.includes(id))
    if (resto.length === p.ids.length) return
    c.pendingRequest = resto.length ? { ...p, ids: resto } : null
  }

  async function chamar(metodo: string, args: unknown[], ctxChamada: ContextoChamada) {
    const fn = handlers[metodo as keyof SaCalls] as ((...a: unknown[]) => unknown) | undefined
    if (!fn) throw new ErroArgumento('metodo')
    return contexto.run(ctxChamada, () => emOperacao(() => fn(...args)))
  }

  return { metodos, chamar, handlers }
}
