// Every change to the computer asks for confirmation in a real window: the cookie alone is never enough.
// Real server and calls, with the fake controller (nothing is installed) and temporary folders.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createEvents } from '../../src/agent/events'
import { createLog } from '../../src/agent/log'
import { createRpc } from '../../src/agent/rpc'
import { WINDOW_HEADER, COOKIE, createLocalServer, cookieName, cookieValue } from '../../src/agent/server'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-confirma-')

/** Request as the browser makes it: the window cookie carries the port in its name and the request says it comes from the window itself. */
function ask(port: number, route: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  const headers = { ...o.headers }
  if (headers.cookie) {
    headers.cookie = headers.cookie.replace(/(^|; )sa_session=/g, `$1${cookieName(port)}=`)
    headers['sec-fetch-site'] ??= 'same-origin'
  }
  return new Promise((ok, failure) => {
    const req = request({ host: '127.0.0.1', port: port, path: route, method: o.method || 'GET', headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let body = ''
      res.on('data', (p) => (body += p))
      res.on('end', () => ok({ status: res.statusCode || 0, headers: res.headers, body }))
    })
    req.on('error', failure)
    if (o.body) req.write(o.body)
    req.end()
  })
}

const can = { toggle: true, update: true, remove: true, open: true }
const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }

/** Fake controller: keeps the jobs that would go to the queue and the pending requests. */
function controller() {
  const effects: string[] = []
  const queue: { kind: string; targets: string[] }[] = []
  const pending: unknown[][] = []
  const index = { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' }, perigo: { id: 'perigo', advanced: 1 }, a1: { id: 'a1' }, a2: { id: 'a2' } } }
  const c = {
    index, installedIndex: index,
    catalog: { packs: [{ id: 'marcado', advanced: 1, mods: ['a1', 'a2'] }, { id: 'comum', mods: ['ollama'] }] },
    web: { exportSkills: () => (effects.push('webExport'), { ok: true, files: [] }), markSent: () => (effects.push('webMarkSent'), []), forget: () => (effects.push('webForget'), []), get: () => null },
    hw: null,
    detectHw: async () => null,
    pendingRequest: null as unknown,
    entryByKey: (k: string) => (k === plugin.key ? plugin : null),
    entries: [plugin],
    isPrivateEntry: () => false,
    agentSources: (names: string[]) => (effects.push('agentSources'), names.map((name) => ({ name, kind: 'user', path: '/casa/.claude/agents/' + name + '.md' }))),
    rescan: async () => void effects.push('rescan'),
    // Like the real one: it only stores (and says it stored) when some id exists in the catalog.
    handleRequest: (...a: unknown[]) => {
      if (!(a[0] as string[]).some((id) => id in index.byId)) return false
      pending.push(a)
      return true
    },
    statusInfo: () => null,
    ops: {
      installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
      updateSteps: () => [{ k: 'header', key: plugin.key }],
      toggleSteps: () => [{ k: 'header', key: plugin.key }],
      removeSteps: () => [{ k: 'header', key: plugin.key }],
    },
    versions: { beforeUpdate: async () => '', previous: () => null, unsaved: () => null },
    jobs: { add: (j: { kind: string; targets: string[] }) => (queue.push(j), { id: String(queue.length), ...j }), answer: () => true },
  }
  return { c, queue, pending, effects }
}

describe('window confirmation', () => {
  const token = 't'.repeat(43)
  const ui = join(tmp(), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const windowsFile = join(tmp(), 'windows.json')
  const { c, queue, pending, effects } = controller()
  const selfUpdate = { install: async () => ((installedAgent = true), true) }
  let installedAgent = false
  const savedSettings: Record<string, unknown>[] = []
  const ctx = { base: '/base', home: '/casa' }
  const settings = { get: () => ({ lang: 'pt' }), set: (p: Record<string, unknown>) => (savedSettings.push(p), { lang: 'pt', ...p }) }
  const account = { erase: async () => (effects.push('accountErase'), {}), webSent: () => undefined }
  const system = { openFolder: () => (effects.push('open'), true), openUrl: () => true, reveal: () => true }
  const rpc = createRpc({ c, ctx, settings, registry: {}, selfUpdate, account, system, autoLang: () => 'pt' } as never)
  let askedWindow = 0
  const options = { port: 0, token, version: '9.9.9', uiDir: ui, methods: rpc.methods, call: rpc.call, events: createEvents(), log: createLog({ dir: null }), windowsFile, onWindowRequest: () => void askedWindow++ }
  const server = createLocalServer(options)
  let port = 0
  const json = { 'content-type': 'application/json' }
  const cookie = `${COOKIE}=${cookieValue(token)}`
  const call = (method: string, args: unknown[], extra: Record<string, string> = {}) => ask(port, `/api/call/${method}`, { method: 'POST', headers: { ...json, cookie, ...extra }, body: JSON.stringify(args) })

  /** The real path: the terminal asks for an entry code, the window comes in and trades the code after the # for the key. */
  async function openWindow() {
    const entry = JSON.parse((await ask(port, '/api/entry', { method: 'POST', headers: { ...json, authorization: `Bearer ${token}` }, body: '{}' })).body).code
    const r = await ask(port, `/enter?c=${entry}&to=/`)
    const code = /#sa-window=([\w-]+)$/.exec(String(r.headers.location))![1]!
    const j = await ask(port, '/api/window', { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ code }) })
    expect(j.status).toBe(200)
    return { windowKey: JSON.parse(j.body).key as string, code }
  }

  beforeAll(async () => {
    port = await server.start()
  })
  afterAll(() => server.stop())

  test('with only the valid cookie, nothing runs: each change becomes a pending request and answers 403', async () => {
    const attempts: [string, unknown[]][] = [
      ['install', [['ollama']]],
      ['update', [[plugin.key]]],
      ['remove', [plugin.key]],
      ['toggle', [plugin.key, false]],
      ['toggle', [plugin.key, true]],
      ['answer', ['1', 'abc']],
      ['updateInstall', []],
    ]
    for (const [method, args] of attempts) {
      const r = await call(method, args)
      expect([method, r.status, JSON.parse(r.body).error]).toEqual([method, 403, 'confirm'])
    }
    expect(queue).toEqual([])
    expect(installedAgent).toBe(false)
    expect(pending.map((p) => p[2])).toEqual(['install', 'update', 'remove', 'disable', 'enable'])
    // Reading the state and building the plan stay free.
    expect((await call('plan', [['ollama']])).status).toBe(200)
  })

  test('the cookie does not open a new window, does not redeem a made-up code and does not shut down the agent', async () => {
    expect((await ask(port, '/api/entry', { method: 'POST', headers: { ...json, cookie }, body: '{}' })).status).toBe(403)
    expect((await ask(port, '/api/shutdown', { method: 'POST', headers: { ...json, cookie }, body: '{}' })).status).toBe(403)
    expect((await ask(port, '/api/window', { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ code: 'x'.repeat(32) }) })).status).toBe(403)
    expect((await call('install', [['ollama']], { [WINDOW_HEADER]: 'chave-inventada-'.repeat(3) })).status).toBe(403)
    // The secret code does not work as a cookie (the cookie is another value).
    expect((await ask(port, '/api/call/plan', { method: 'POST', headers: { ...json, cookie: `${COOKIE}=${token}` }, body: '[["ollama"]]' })).status).toBe(401)
    expect(queue).toEqual([])
  })

  test('in the window opened through the entry path, the same call runs', async () => {
    const { windowKey, code } = await openWindow()
    const r = await call('install', [['ollama']], { [WINDOW_HEADER]: windowKey })
    expect(r.status).toBe(200)
    expect(queue.at(-1)).toMatchObject({ kind: 'install', targets: ['ollama'] })
    expect((await call('remove', [plugin.key], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    expect(queue.at(-1)!.kind).toBe('remove')
    // The code after the # works only once.
    expect((await ask(port, '/api/window', { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ code }) })).status).toBe(403)
  })

  test('the key stays valid after a restart; a window without a key asks the agent for another', async () => {
    const { windowKey } = await openWindow()
    const other = createLocalServer(options)
    const p2 = await other.start()
    try {
      const r = await ask(p2, '/api/call/toggle', { method: 'POST', headers: { ...json, cookie, [WINDOW_HEADER]: windowKey }, body: JSON.stringify([plugin.key, false]) })
      expect(r.status).toBe(200)
      expect((await ask(p2, '/api/new-window', { method: 'POST', headers: { ...json, cookie }, body: '{}' })).status).toBe(200)
      expect(askedWindow).toBe(1)
    } finally {
      await other.stop()
    }
  })

  test('"Desconectar as outras janelas": only the calling window keeps its key, and only with a key', async () => {
    const a = await openWindow()
    const b = await openWindow()
    const toggle = (key: string) => call('toggle', [plugin.key, false], { [WINDOW_HEADER]: key })
    expect((await toggle(b.windowKey)).status).toBe(200)
    // Without a key it changes nothing: 403, as any change.
    expect(JSON.parse((await call('revokeWindows', [])).body).error).toBe('confirm')
    expect((await toggle(b.windowKey)).status).toBe(200)
    const r = await call('revokeWindows', [], { [WINDOW_HEADER]: a.windowKey })
    expect(r.status).toBe(200)
    expect(JSON.parse(r.body).value).toBeGreaterThanOrEqual(1)
    expect((await toggle(a.windowKey)).status).toBe(200)
    expect(JSON.parse((await toggle(b.windowKey)).body).error).toBe('confirm')
    expect(JSON.parse(readFileSync(windowsFile, 'utf8')).windows).toHaveLength(1)
  })

  test('a key stops working when the secret code changes; a file from before the fingerprint keeps its keys', async () => {
    const { windowKey } = await openWindow()
    const newToken = 'u'.repeat(43)
    const toggle = (p: number, tk: string, key: string) =>
      ask(p, '/api/call/toggle', { method: 'POST', headers: { ...json, cookie: `${COOKIE}=${cookieValue(tk)}`, [WINDOW_HEADER]: key }, body: JSON.stringify([plugin.key, false]) })
    const other = createLocalServer({ ...options, token: newToken })
    const p2 = await other.start()
    try {
      const r = await toggle(p2, newToken, windowKey)
      expect([r.status, JSON.parse(r.body).error]).toEqual([403, 'confirm'])
    } finally {
      await other.stop()
    }
    // windows.json written before the fingerprint: the key goes on working and the file gets the fingerprint.
    const old = join(tmp(), 'windows.json')
    const key = 'k'.repeat(43)
    writeFileSync(old, JSON.stringify({ windows: [createHash('sha256').update(key).digest('hex')] }))
    const third = createLocalServer({ ...options, windowsFile: old })
    const p3 = await third.start()
    try {
      expect((await toggle(p3, token, key)).status).toBe(200)
      expect(JSON.parse(readFileSync(old, 'utf8')).fingerprint).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await third.stop()
    }
  })

  test('advanced use: with the key and without the "li os avisos" check, install fails with warnings, without a job and without a pending request (R6)', async () => {
    const { windowKey } = await openWindow()
    const before = { queue: queue.length, pending: pending.length }
    // Item marked as advanced, and a marked pack that comes whole in the plan (even with no item marked).
    for (const ids of [['perigo'], ['a1', 'a2'], ['ollama', 'perigo']]) {
      for (const args of [[ids], [ids, false]]) {
        const r = await call('install', args, { [WINDOW_HEADER]: windowKey })
        expect([ids, r.status, JSON.parse(r.body).error]).toEqual([ids, 400, 'warnings'])
      }
    }
    expect({ queue: queue.length, pending: pending.length }).toEqual(before)
    // With the check, it runs. A plan without advanced use does not ask for the check.
    expect((await call('install', [['perigo'], true], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    expect((await call('install', [['a1', 'a2'], true], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    expect((await call('install', [['ollama']], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    expect(queue.length).toBe(before.queue + 3)
    // Without the key, it is still 403 and the request stays pending for the window.
    const r = await call('install', [['perigo'], true])
    expect([r.status, JSON.parse(r.body).error]).toEqual([403, 'confirm'])
  })

  test('install runs only the plan the window showed: one that changed since plan fails with 400 and creates no job (install-plan R20)', async () => {
    const { windowKey } = await openWindow()
    const shown = JSON.parse((await call('plan', [['ollama']])).body).value.fingerprint as string
    expect(shown).toMatch(/^[0-9a-f]{64}$/)
    const before = queue.length
    // The same plan runs.
    expect((await call('install', [['ollama'], false, shown], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    // The catalog or the PC changed in between: the plan built now has one more command.
    const original = c.ops.installPlan
    c.ops.installPlan = ((ids: string[]) => ({ ...original(ids), steps: [{ k: 'exec', file: 'git', args: ['clone', 'https://example.com/x'] }] })) as never
    try {
      const r = await call('install', [['ollama'], false, shown], { [WINDOW_HEADER]: windowKey })
      expect([r.status, JSON.parse(r.body).error]).toEqual([400, 'argument'])
      expect(queue.length).toBe(before + 1)
      // The new plan has another fingerprint, and that one runs.
      const now = JSON.parse((await call('plan', [['ollama']])).body).value.fingerprint as string
      expect(now).not.toBe(shown)
      expect((await call('install', [['ollama'], false, now], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    } finally {
      c.ops.installPlan = original
    }
    // A window from before this version, which sends no fingerprint, still installs.
    expect((await call('install', [['ollama']], { [WINDOW_HEADER]: windowKey })).status).toBe(200)
    expect(queue.length).toBe(before + 3)
  })

  test('risky settings (base folder, open, .zip and Drive data) ask for the key: without it, 403 and nothing changes (R7)', async () => {
    const before = { effects: effects.length, settings: savedSettings.length, pending: pending.length, base: ctx.base }
    const attempts: [string, unknown[]][] = [
      ['settings', [{ base: '/outra' }]],
      ['settings', [{ base: '/outra', theme: 'dark' }]],
      ['open', [{ path: '/casa' }]],
      ['open', [{ reveal: '/casa/x' }]],
      ['webExport', [plugin.key]],
      ['webMarkSent', [plugin.key, ['x'], true]],
      ['webForget', [plugin.key]],
      ['accountErase', []],
    ]
    for (const [method, args] of attempts) {
      const r = await call(method, args)
      expect([method, r.status, JSON.parse(r.body).error]).toEqual([method, 403, 'confirm'])
    }
    expect({ effects: effects.length, settings: savedSettings.length, pending: pending.length, base: ctx.base }).toEqual(before)
    // A setting without a base also changes something: only with the key (#131).
    expect((await call('settings', [{ theme: 'dark' }])).status).toBe(403)
    expect((await call('settings', [{ autoCheck: false }])).status).toBe(403)
    expect(savedSettings).toEqual([])
  })

  test('metadata and lists also ask for the key: skip version, mark, cancel, clear, account and folder (#131)', async () => {
    const attempts: [string, unknown[]][] = [
      ['ignoreVersion', [plugin.key, '1.0.0']],
      ['mark', ['ollama', true]],
      ['cancel', ['1']],
      ['clearJobs', []],
      ['accountDismiss', ['ollama']],
      ['accountLogin', []],
      ['accountLogout', []],
      ['pickFolder', []],
      ['revokeWindows', []],
      ['emptyTrash', []],
      ['removeAgent', ['mine']],
      ['saveSecurityReport', []],
      ['skillProject', []],
      ['backupNow', []],
      ['backupPlan', ['f1']],
      ['backupRestore', ['f1', 'm1']],
      ['analyze', [{ key: plugin.key }, true]],
      ['stopAnalysis', []],
      ['settingOff', ['hook:user:a1b2c3d4:PreToolUse:0.0:11aa22bb']],
      ['settingOn', ['hook:user:a1b2c3d4:PreToolUse:0.0:11aa22bb']],
    ]
    for (const [method, args] of attempts) {
      const r = await call(method, args)
      expect([method, r.status, JSON.parse(r.body).error]).toEqual([method, 403, 'confirm'])
    }
  })

  test('the 403 says whether the request was really stored: only when there is a catalog item (#131)', async () => {
    const stored = async (method: string, args: unknown[]) => JSON.parse((await call(method, args)).body).stored
    expect(await stored('install', [['ollama']])).toBe(true)
    expect(await stored('install', [['id-que-nao-existe']])).toBe(false)
    expect(await stored('update', [[plugin.key]])).toBe(true)
    expect(await stored('update', [['plugin:fora@x']])).toBe(false)
    expect(await stored('open', [{ path: '/casa' }])).toBe(false)
    expect(await stored('settings', [{ theme: 'dark' }])).toBe(false)
  })

  test('with the window key, the same settings calls run (R7)', async () => {
    const { windowKey } = await openWindow()
    const h = { [WINDOW_HEADER]: windowKey }
    // A folder that exists and accepts writing (one that does not is refused: settings.md R4).
    const other = tmp()
    expect((await call('settings', [{ base: other }], h)).status).toBe(200)
    expect(ctx.base).toBe(other)
    expect((await call('open', [{ path: '/casa' }], h)).status).toBe(200)
    expect((await call('webExport', [plugin.key], h)).status).toBe(200)
    expect((await call('webForget', [plugin.key], h)).status).toBe(200)
    expect((await call('accountErase', [], h)).status).toBe(200)
    expect(effects.slice(-4)).toEqual(['open', 'webExport', 'webForget', 'accountErase'])
  })
})

describe('context of each call (#130)', () => {
  test('two calls at the same time: after the await, each one goes on with the language and key of its own call', async () => {
    const { c, queue } = controller()
    let release: () => void = () => undefined
    const gate = new Promise<void>((ok) => (release = ok))
    // The first call waits here; the second goes straight through.
    let first = true
    c.versions.beforeUpdate = async () => {
      if (first) {
        first = false
        await gate
      }
      return ''
    }
    const settings = { get: () => ({ lang: 'auto' }) }
    const rpc = createRpc({ c, ctx: { home: '/casa' }, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: (ctx?: { languages: string[] }) => (ctx?.languages[0] === 'en' ? 'en' : 'pt') } as never)
    const call = (language: string) => rpc.call('update', [[plugin.key]], { languages: [language], confirmed: true })
    const a = call('en')
    await new Promise((r) => setTimeout(r, 10))
    await call('pt')
    release()
    await a
    const [fromSecond, fromFirst] = queue.map((j) => (j as unknown as { title: string }).title)
    // The same call alone, in each language, shows the expected title.
    const alone = async (language: string) => {
      const before = queue.length
      await call(language)
      return (queue[before] as unknown as { title: string }).title
    }
    expect(fromFirst).toBe(await alone('en'))
    expect(fromSecond).toBe(await alone('pt'))
    expect(fromFirst).not.toBe(fromSecond)
  })
})
