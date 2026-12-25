// Base folder and item removal (#132).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { loadCatalog } from '../../src/agent/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { createOps } from '../../src/agent/ops'
import { createOwnTrash } from '../../src/agent/own-trash'
import { createRpc } from '../../src/agent/rpc'
import { createScanner } from '../../src/agent/scanner'
import { createSystem, windowsTrashScript } from '../../src/agent/system'

/**
 * `other`: folders that are "on another disk" (renaming between them and the rest gives EXDEV, as between two HDDs).
 * `inUse`: paths that Windows does not allow to be renamed (a program open in them).
 */
const disk = vi.hoisted(() => ({ other: new Set<string>(), inUse: new Set<string>() }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const onOther = (p: string) => [...disk.other].some((d) => p.startsWith(d))
  const renameSync: typeof fs.renameSync = (from, to) => {
    if (disk.inUse.has(String(from))) throw Object.assign(new Error(`EPERM: ${from}`), { code: 'EPERM' })
    if (onOther(String(from)) !== onOther(String(to))) throw Object.assign(new Error(`EXDEV: ${from}`), { code: 'EXDEV' })
    return fs.renameSync(from, to)
  }
  return { ...fs, default: { ...fs, renameSync }, renameSync }
})
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-base-')

describe('base folder', () => {
  test('changing the base folder redoes the list right away: what the app installed in the old base leaves it; another setting does not', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const old = join(home, 'antiga')
    const fresh = join(home, 'nova')
    ctx.base = old
    mkdirSync(join(old, 'open-webui'), { recursive: true })
    mkdirSync(fresh)
    const nothing: ExecLike = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, nothing), exec: nothing })
    const { cat } = loadCatalog(ctx)
    const registry = createRegistry({ registryFile: join(home, 'registry.json') })
    // The app installed Open WebUI in the old base; ComfyUI the user marked as "já tenho".
    registry.mark('open-webui', 'app')
    registry.mark('comfyui', 'mark')
    let scans = 0
    let entries: Entry[] = []
    let detections = 0
    const c = { rescan: async () => void (scans++, (entries = (await scan(cat, registry.get())).entries)), stateForWindow: () => ({}), get entries() { return entries }, detectHw: async () => void detections++, resendHw: () => undefined }
    await c.rescan()
    expect(entries.map((e) => e.key)).toContain('folder:open-webui')
    const settings = createSettings({ settingsFile: join(home, 'app-settings.json') })
    const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { setAuto: () => undefined }, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<any>
    await appWindow('settings', { theme: 'dark' })
    expect(scans).toBe(1)
    const r = await appWindow('settings', { base: fresh })
    expect(ctx.base).toBe(fresh)
    expect(r.paths.base).toBe(fresh)
    expect(scans).toBe(2)
    // My PC's free disk is the base folder's: changing the base detects again.
    expect(detections).toBe(1)
    // The old folder stays where it was, but Open WebUI leaves the list (it does not come back as "já tenho" without the folder).
    expect(existsSync(join(old, 'open-webui'))).toBe(true)
    expect(entries.filter((e) => e.itemId === 'open-webui')).toEqual([])
    expect(Object.keys(registry.get().items)).toEqual(['comfyui'])
    expect(entries.map((e) => e.key)).toContain('manual:comfyui')
  })

  test('own trash on another disk: only a rename, to the .sa-trash next to the item, without copying (Linux without gio and Mac without access to the trash)', async () => {
    for (const os of ['linux', 'mac'] as const) {
      const home = tmp()
      const own = join(tmp(), 'trash')
      // The base folder on a second HDD: renaming it to the home or to the own trash gives EXDEV.
      const base = tmp()
      disk.other.add(base)
      const target = join(base, 'ollama')
      mkdirSync(join(target, 'modelos'), { recursive: true })
      writeFileSync(join(target, 'modelos', 'm.bin'), 'pesado')
      const s = createSystem({ os, env: {}, home: home, ownTrash: own, find: () => null })
      const where = await s.trash(target)
      expect(existsSync(target)).toBe(false)
      // Nothing was copied to the other disk.
      expect(existsSync(own) ? readdirSync(own) : []).toEqual([])
      const [saved] = readdirSync(join(base, '.sa-trash'))
      expect(saved).toMatch(/-ollama$/)
      // Returns where it ended up: the system trash does not show the folder.
      expect(where).toBe(join(base, '.sa-trash', saved!))
      expect(readFileSync(join(base, '.sa-trash', saved!, 'modelos', 'm.bin'), 'utf8')).toBe('pesado')
    }
  })

  test('own trash with the folder in use: the removal fails and nothing is touched', async () => {
    const own = join(tmp(), 'trash')
    const target = join(tmp(), 'open-webui')
    mkdirSync(join(target, '.venv'), { recursive: true })
    writeFileSync(join(target, '.venv', 'python.exe'), 'aberto')
    disk.inUse.add(target)
    const s = createSystem({ os: 'win', env: {}, home: tmp(), ownTrash: own, run: async () => ({ status: 3, stdout: '' }) })
    expect(await s.trash(target)).toBe(false)
    expect(readFileSync(join(target, '.venv', 'python.exe'), 'utf8')).toBe('aberto')
    expect(existsSync(own) ? readdirSync(own) : []).toEqual([])
    disk.inUse.delete(target)
  })

  test('Windows Recycle Bin: only sends when it keeps the item; otherwise goes to the own folder', async () => {
    const script = windowsTrashScript("C:\\Users\\Ana\\SpecialistAgent\\o'llama")
    const erase = script.indexOf('DeleteDirectory')
    // Network or removable disk, "do not move to the Recycle Bin", policy, unreadable configuration and an item larger than the trash: exits before deleting.
    for (const check of ['NoRecycleFiles', "DriveType -ne 'Fixed'", 'NukeOnDelete -eq 1', '$null -eq $cfg.MaxCapacity', '-ge [int64]$cfg.MaxCapacity * 1MB']) {
      const i = script.indexOf(check)
      expect(i, check).toBeGreaterThan(-1)
      expect(i, check).toBeLessThan(erase)
    }
    expect(script).toContain("$p = 'C:\\Users\\Ana\\SpecialistAgent\\o''llama'")
    // The script refused (exit 3): the whole folder goes to the own trash.
    const own = join(tmp(), 'trash')
    const target = join(tmp(), 'grande')
    mkdirSync(target)
    writeFileSync(join(target, 'modelo.bin'), 'pesado')
    const s = createSystem({ os: 'win', env: {}, home: tmp(), ownTrash: own, run: async () => ({ status: 3, stdout: '' }) })
    const where = await s.trash(target)
    expect(existsSync(target)).toBe(false)
    expect(where).toBe(join(own, readdirSync(own)[0]!))
    expect(readFileSync(join(own, readdirSync(own)[0]!, 'modelo.bin'), 'utf8')).toBe('pesado')
    // The Windows Recycle Bin kept it (exit 0 and the folder left): nothing to warn about.
    const other = join(tmp(), 'pequena')
    mkdirSync(other)
    const rmdir = async () => (rmSync(other, { recursive: true }), { status: 0, stdout: '' })
    expect(await createSystem({ os: 'win', env: {}, home: tmp(), ownTrash: own, run: rmdir }).trash(other)).toBe(true)
  })

  test('removing a folder that stayed in the own folder: the job says where it is; in the system trash, it does not', async () => {
    const folder = { key: 'folder:comfyui', source: 'folder', id: 'comfyui', itemId: 'comfyui', kind: 'app', name: 'ComfyUI', enabled: null, path: '/base/ComfyUI', can: { toggle: false, update: false, remove: true, open: true } } as Entry
    const ctx = createEnv({ home: tmp(), os: 'win', env: {} })
    for (const lang of ['pt', 'en'] as const) {
      for (const [response, warning] of [['D:\\SpecialistAgent\\.sa-trash\\2026-ComfyUI', true], [true, false], [false, false]] as const) {
        const ops = createOps({ ctx, claude: {} as never, exec: {} as never, trash: async () => response, registry: { unmark() {} } as never })
        const step = ops.removeSteps(folder, { lang })[1]!
        const lines: string[] = []
        expect(await step.run!((l) => void lines.push(l), {} as never)).toEqual({ ok: response !== false })
        if (warning) {
          expect(lines).toHaveLength(1)
          expect(lines[0]).toMatch(/^! /)
          expect(lines[0]).toContain('D:\\SpecialistAgent\\.sa-trash\\2026-ComfyUI')
          expect(lines[0]).toMatch(lang === 'pt' ? /apague de lá/ : /delete it from there/)
        } else expect(lines).toEqual([])
      }
    }
  })

  test('a base folder outside the catalog cannot be removed or updated', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    // The base changed to the home folder: along with the app's folder, the user's folders.
    ctx.base = home
    mkdirSync(join(home, 'open-webui'))
    mkdirSync(join(home, 'Documentos'))
    // A repository of the user, with a remote: "Atualizar" would run git pull in it.
    mkdirSync(join(home, 'projetos-x', '.git'), { recursive: true })
    writeFileSync(join(home, 'projetos-x', '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/pessoa/projetos-x.git\n')
    const nothing: ExecLike = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, nothing), exec: nothing })
    const by = Object.fromEntries((await scan(loadCatalog(ctx).cat)).entries.map((e) => [e.key, e]))
    expect(by['folder:open-webui']!.can.remove).toBe(true)
    expect(by['folder:Documentos']!.can.remove).toBe(false)
    expect(by['folder:projetos-x']!.remote).toBe('https://github.com/pessoa/projetos-x.git')
    expect(by['folder:projetos-x']!.can).toMatchObject({ update: false, remove: false, open: true })
  })

  test('a system program without npm can be removed: Windows opens the list, Mac and Linux only say how', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const withOllama: ExecLike = { has: () => false, which: (c: string) => (c === 'ollama' ? '/usr/bin/ollama' : null), tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, withOllama), exec: withOllama })
    const prog = (await scan(loadCatalog(ctx).cat)).entries.find((e) => e.key === 'program:ollama')!
    expect(prog.npm).toBeUndefined()
    expect(prog.can.remove).toBe(true)
    const steps = (os: 'win' | 'mac' | 'linux', lang: 'pt' | 'en' = 'pt') =>
      createOps({ ctx: { ...ctx, os }, claude: {} as never, exec: withOllama, trash: async () => true, registry: { unmark() {} } as never }).removeSteps(prog, { lang }) as { k: string; url?: string; text?: string }[]
    expect(steps('win').map((s) => s.k)).toEqual(['header', 'open', 'note', 'fn'])
    expect(steps('win')[1]!.url).toBe('ms-settings:appsfeatures')
    for (const os of ['mac', 'linux'] as const) {
      expect(steps(os).map((s) => s.k)).toEqual(['header', 'note', 'fn'])
      // Nothing was opened: the note does not say it opened.
      expect(steps(os)[1]!.text).not.toMatch(/Abri|abro/)
      expect(steps(os, 'en')[1]!.text).not.toMatch(/opened|open it/i)
    }
    expect(steps('linux')[1]!.text).toContain('gerenciador de programas')
  })

  test('update checks can.update, like enable and remove', async () => {
    const can = { toggle: true, update: false, remove: true, open: true }
    const noRemote = { key: 'skill:minha', source: 'skill', id: 'minha', itemId: null, kind: 'skill', name: 'minha', enabled: true, path: '/s/minha', can }
    const builtin = { key: 'plugin:x@builtin', source: 'plugin', id: 'x@builtin', itemId: null, kind: 'plugin', name: 'x', enabled: true, marketplace: 'builtin', can }
    const withRemote = { ...noRemote, key: 'skill:outra', id: 'outra', remote: 'https://github.com/a/b', can: { ...can, update: true } }
    const entries = [noRemote, builtin, withRemote]
    const queue: { targets: string[] }[] = []
    const requests: string[] = []
    const c = {
      index: { byId: {} }, installedIndex: { byId: {} },
      hw: null,
      pendingRequest: null,
      entryByKey: (k: string) => entries.find((e) => e.key === k) || null,
      ops: { updateSteps: (e: { key: string }) => (requests.push(e.key), [{ k: 'header', key: e.key }, { k: 'exec', file: 'git', args: ['pull'] }]) },
      versions: { beforeUpdate: async () => '', unsaved: () => null },
      jobs: { add: (j: { targets: string[] }) => (queue.push(j), { id: '1', ...j }) },
    }
    const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<any>
    expect(await appWindow('update', [noRemote.key, builtin.key])).toBeNull()
    expect(requests).toEqual([])
    expect(queue).toEqual([])
    await appWindow('update', [noRemote.key, withRemote.key, builtin.key])
    expect(requests).toEqual([withRemote.key])
    expect(queue.map((j) => j.targets)).toEqual([[withRemote.key]])
  })

  test('settings file edited by hand: an invalid value goes back to the default', () => {
    const file = join(tmp(), 'app-settings.json')
    writeFileSync(file, JSON.stringify({ base: 42, notify: 'sim', lang: 'xx', theme: 'dark', autoCheck: false, autoUpdate: 1, lastCheck: { x: 1 }, reportedGpu: { vram: 'muito' }, contextWindow: 123456, extra: true }))
    const s = createSettings({ settingsFile: file })
    expect(s.get()).toEqual({ lang: 'auto', theme: 'dark', base: '', autoCheck: false, notify: true, autoUpdate: false, lastCheck: null, reportedGpu: null, contextWindow: null, accountHintClosed: false, dismissedTips: [] })
    // Writing also only accepts a valid value.
    expect(s.set({ notify: 'não' as never, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })).toMatchObject({ notify: true, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })
    // A relative base in the file (it would depend on where the agent started) goes back to the default.
    writeFileSync(file, JSON.stringify({ base: 'Modelos' }))
    expect(createSettings({ settingsFile: file }).get().base).toBe('')
  })

  test("the app's own trash: Settings reads its size and only the button deletes it, with the orphan .zip files (files on disk R15)", async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const kept = join(ctx.trashDir, '2026-12-01-joão')
    mkdirSync(join(kept, 'modelos'), { recursive: true })
    writeFileSync(join(kept, 'modelos', 'peso.bin'), 'x'.repeat(1000))
    const besides = join(ctx.base, '.sa-trash', '2026-12-02-comfyui')
    mkdirSync(besides, { recursive: true })
    writeFileSync(join(besides, 'a.txt'), 'y'.repeat(200))
    const webFolder = join(ctx.base, 'Para a web')
    mkdirSync(webFolder, { recursive: true })
    writeFileSync(join(webFolder, 'esquecido.zip'), 'z'.repeat(50))
    writeFileSync(join(webFolder, 'em-uso.zip'), 'w'.repeat(30))
    const web = { list: () => [{ key: 'skill:x', name: 'X', itemId: null, at: '', files: [{ name: 'em-uso', file: join(webFolder, 'em-uso.zip'), size: 30 }] }] }
    const trash = createOwnTrash(ctx, web)
    expect(await trash.info()).toEqual({ items: 3, bytes: 1250 })
    // Reading changes nothing.
    expect(existsSync(kept) && existsSync(besides)).toBe(true)
    expect(await trash.empty()).toEqual({ items: 0, bytes: 0 })
    expect(existsSync(kept) || existsSync(besides) || existsSync(join(webFolder, 'esquecido.zip'))).toBe(false)
    // The .zip a record lists, and the trash folders themselves, stay.
    expect(existsSync(join(webFolder, 'em-uso.zip'))).toBe(true)
    expect(readdirSync(ctx.trashDir)).toEqual([])
  })

  test('a base folder that is relative, does not exist or is a file is refused (400 argumento) and nothing changes (R3, R4)', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const before = ctx.base
    const file = join(home, 'arquivo.txt')
    writeFileSync(file, 'x')
    let scans = 0
    const c = { rescan: async () => void scans++, stateForWindow: () => ({}), entries: [], detectHw: async () => null, resendHw: () => undefined }
    const settings = createSettings({ settingsFile: join(home, 'app-settings.json') })
    const rpc = createRpc({ c, ctx, settings, registry: { get: () => ({ items: {} }) }, selfUpdate: { setAuto: () => undefined }, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const appWindow = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<any>
    for (const base of ['Modelos', join(home, 'nao-existe'), file, 42]) {
      await expect(appWindow('settings', { base, theme: 'dark' })).rejects.toMatchObject({ name: 'ArgumentError', message: 'base' })
    }
    expect({ base: ctx.base, saved: settings.get(), scans }).toEqual({ base: before, saved: expect.objectContaining({ base: '', theme: 'auto' }), scans: 0 })
    // A folder that exists and accepts writing goes, and the write test leaves nothing in it.
    const fresh = join(home, 'Modelos de IA')
    mkdirSync(fresh)
    await appWindow('settings', { base: fresh })
    expect(ctx.base).toBe(fresh)
    expect(readdirSync(fresh)).toEqual([])
    // Empty goes back to the default.
    await appWindow('settings', { base: '' })
    expect(ctx.base).toBe(before)
  })
})
