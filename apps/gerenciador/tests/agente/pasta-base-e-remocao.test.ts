// Base folder and item removal (#132).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { loadCatalog } from '../../src/agente/catalog'
import { createClaude } from '../../src/agente/claude'
import { createEnv } from '../../src/agente/env'
import type { ExecLike } from '../../src/agente/exec'
import { createOps } from '../../src/agente/ops'
import { criarRpc } from '../../src/agente/rpc'
import { createScanner } from '../../src/agente/scanner'
import { criarSistema, scriptLixeiraWindows } from '../../src/agente/sistema'

/**
 * `outro`: folders that are "on another disk" (renaming between them and the rest gives EXDEV, as between two HDDs).
 * `emUso`: paths that Windows does not allow to be renamed (a program open in them).
 */
const disco = vi.hoisted(() => ({ outro: new Set<string>(), emUso: new Set<string>() }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const noOutro = (p: string) => [...disco.outro].some((d) => p.startsWith(d))
  const renameSync: typeof fs.renameSync = (de, para) => {
    if (disco.emUso.has(String(de))) throw Object.assign(new Error(`EPERM: ${de}`), { code: 'EPERM' })
    if (noOutro(String(de)) !== noOutro(String(para))) throw Object.assign(new Error(`EXDEV: ${de}`), { code: 'EXDEV' })
    return fs.renameSync(de, para)
  }
  return { ...fs, default: { ...fs, renameSync }, renameSync }
})
import { createRegistry, createSettings } from '../../src/agente/store'
import type { Entry } from '../../src/shared/types'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-base-'))

describe('pasta base', () => {
  test('trocar a pasta base refaz a lista na hora: o que o app instalou na base antiga sai dela; outro ajuste não', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const antiga = join(home, 'antiga')
    const nova = join(home, 'nova')
    ctx.base = antiga
    mkdirSync(join(antiga, 'open-webui'), { recursive: true })
    mkdirSync(nova)
    const nada: ExecLike = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, nada), exec: nada })
    const { cat } = loadCatalog(ctx)
    const registry = createRegistry({ registryFile: join(home, 'registry.json') })
    // The app installed Open WebUI in the old base; ComfyUI the user marked as "já tenho".
    registry.mark('open-webui', 'app')
    registry.mark('comfyui', 'mark')
    let scans = 0
    let entries: Entry[] = []
    let deteccoes = 0
    const c = { rescan: async () => void (scans++, (entries = (await scan(cat, registry.get())).entries)), stateForWindow: () => ({}), get entries() { return entries }, detectHw: async () => void deteccoes++, mostrarHw: () => undefined }
    await c.rescan()
    expect(entries.map((e) => e.key)).toContain('folder:open-webui')
    const settings = createSettings({ settingsFile: join(home, 'app-settings.json') })
    const rpc = criarRpc({ c, ctx, settings, registry, atualizacao: { setAuto: () => undefined }, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<any>
    await janela('settings', { theme: 'dark' })
    expect(scans).toBe(1)
    const r = await janela('settings', { base: nova })
    expect(ctx.base).toBe(nova)
    expect(r.paths.base).toBe(nova)
    expect(scans).toBe(2)
    // My PC's free disk is the base folder's: changing the base detects again.
    expect(deteccoes).toBe(1)
    // The old folder stays where it was, but Open WebUI leaves the list (it does not come back as "já tenho" without the folder).
    expect(existsSync(join(antiga, 'open-webui'))).toBe(true)
    expect(entries.filter((e) => e.itemId === 'open-webui')).toEqual([])
    expect(Object.keys(registry.get().items)).toEqual(['comfyui'])
    expect(entries.map((e) => e.key)).toContain('manual:comfyui')
  })

  test('lixeira própria em outro disco: só troca de nome, para a .sa-lixeira ao lado do item, sem copiar (Linux sem gio e Mac sem acesso à lixeira)', async () => {
    for (const os of ['linux', 'mac'] as const) {
      const casa = tmp()
      const propria = join(tmp(), 'lixeira')
      // The base folder on a second HDD: renaming it to the home or to the own trash gives EXDEV.
      const base = tmp()
      disco.outro.add(base)
      const alvo = join(base, 'ollama')
      mkdirSync(join(alvo, 'modelos'), { recursive: true })
      writeFileSync(join(alvo, 'modelos', 'm.bin'), 'pesado')
      const s = criarSistema({ os, env: {}, home: casa, lixeiraPropria: propria, achar: () => null })
      const onde = await s.lixeira(alvo)
      expect(existsSync(alvo)).toBe(false)
      // Nothing was copied to the other disk.
      expect(existsSync(propria) ? readdirSync(propria) : []).toEqual([])
      const [guardada] = readdirSync(join(base, '.sa-lixeira'))
      expect(guardada).toMatch(/-ollama$/)
      // Returns where it ended up: the system trash does not show the folder.
      expect(onde).toBe(join(base, '.sa-lixeira', guardada!))
      expect(readFileSync(join(base, '.sa-lixeira', guardada!, 'modelos', 'm.bin'), 'utf8')).toBe('pesado')
    }
  })

  test('lixeira própria com a pasta em uso: a remoção falha e nada é mexido', async () => {
    const propria = join(tmp(), 'lixeira')
    const alvo = join(tmp(), 'open-webui')
    mkdirSync(join(alvo, '.venv'), { recursive: true })
    writeFileSync(join(alvo, '.venv', 'python.exe'), 'aberto')
    disco.emUso.add(alvo)
    const s = criarSistema({ os: 'win', env: {}, home: tmp(), lixeiraPropria: propria, run: async () => ({ status: 3, stdout: '' }) })
    expect(await s.lixeira(alvo)).toBe(false)
    expect(readFileSync(join(alvo, '.venv', 'python.exe'), 'utf8')).toBe('aberto')
    expect(existsSync(propria) ? readdirSync(propria) : []).toEqual([])
    disco.emUso.delete(alvo)
  })

  test('Lixeira do Windows: só manda quando ela guarda o item; senão vai para a pasta própria', async () => {
    const script = scriptLixeiraWindows("C:\\Users\\Ana\\SpecialistAgent\\o'llama")
    const apagar = script.indexOf('DeleteDirectory')
    // Network or removable disk, "do not move to the Recycle Bin", policy, unreadable configuration and an item larger than the trash: exits before deleting.
    for (const conferencia of ['NoRecycleFiles', "DriveType -ne 'Fixed'", 'NukeOnDelete -eq 1', '$null -eq $cfg.MaxCapacity', '-ge [int64]$cfg.MaxCapacity * 1MB']) {
      const i = script.indexOf(conferencia)
      expect(i, conferencia).toBeGreaterThan(-1)
      expect(i, conferencia).toBeLessThan(apagar)
    }
    expect(script).toContain("$p = 'C:\\Users\\Ana\\SpecialistAgent\\o''llama'")
    // The script refused (exit 3): the whole folder goes to the own trash.
    const propria = join(tmp(), 'lixeira')
    const alvo = join(tmp(), 'grande')
    mkdirSync(alvo)
    writeFileSync(join(alvo, 'modelo.bin'), 'pesado')
    const s = criarSistema({ os: 'win', env: {}, home: tmp(), lixeiraPropria: propria, run: async () => ({ status: 3, stdout: '' }) })
    const onde = await s.lixeira(alvo)
    expect(existsSync(alvo)).toBe(false)
    expect(onde).toBe(join(propria, readdirSync(propria)[0]!))
    expect(readFileSync(join(propria, readdirSync(propria)[0]!, 'modelo.bin'), 'utf8')).toBe('pesado')
    // The Windows Recycle Bin kept it (exit 0 and the folder left): nothing to warn about.
    const outro = join(tmp(), 'pequena')
    mkdirSync(outro)
    const rmdir = async () => (rmSync(outro, { recursive: true }), { status: 0, stdout: '' })
    expect(await criarSistema({ os: 'win', env: {}, home: tmp(), lixeiraPropria: propria, run: rmdir }).lixeira(outro)).toBe(true)
  })

  test('remover pasta que ficou na pasta própria: a tarefa avisa onde ela está; na lixeira do sistema, não', async () => {
    const pasta = { key: 'folder:comfyui', source: 'folder', id: 'comfyui', itemId: 'comfyui', kind: 'app', name: 'ComfyUI', enabled: null, path: '/base/ComfyUI', can: { toggle: false, update: false, remove: true, open: true } } as Entry
    const ctx = createEnv({ home: tmp(), os: 'win', env: {} })
    for (const lang of ['pt', 'en'] as const) {
      for (const [resposta, aviso] of [['D:\\SpecialistAgent\\.sa-lixeira\\2026-ComfyUI', true], [true, false], [false, false]] as const) {
        const ops = createOps({ ctx, claude: {} as never, exec: {} as never, trash: async () => resposta, registry: { unmark() {} } as never })
        const passo = ops.removeSteps(pasta, { lang })[1]!
        const linhas: string[] = []
        expect(await passo.run!((l) => void linhas.push(l), {} as never)).toEqual({ ok: resposta !== false })
        if (aviso) {
          expect(linhas).toHaveLength(1)
          expect(linhas[0]).toMatch(/^! /)
          expect(linhas[0]).toContain('D:\\SpecialistAgent\\.sa-lixeira\\2026-ComfyUI')
          expect(linhas[0]).toMatch(lang === 'pt' ? /apague de lá/ : /delete it from there/)
        } else expect(linhas).toEqual([])
      }
    }
  })

  test('pasta da base fora do catálogo não pode ser removida nem atualizada', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    // The base changed to the home folder: along with the app's folder, the user's folders.
    ctx.base = home
    mkdirSync(join(home, 'open-webui'))
    mkdirSync(join(home, 'Documentos'))
    // A repository of the user, with a remote: "Atualizar" would run git pull in it.
    mkdirSync(join(home, 'projetos-x', '.git'), { recursive: true })
    writeFileSync(join(home, 'projetos-x', '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/pessoa/projetos-x.git\n')
    const nada: ExecLike = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, nada), exec: nada })
    const by = Object.fromEntries((await scan(loadCatalog(ctx).cat)).entries.map((e) => [e.key, e]))
    expect(by['folder:open-webui']!.can.remove).toBe(true)
    expect(by['folder:Documentos']!.can.remove).toBe(false)
    expect(by['folder:projetos-x']!.remote).toBe('https://github.com/pessoa/projetos-x.git')
    expect(by['folder:projetos-x']!.can).toMatchObject({ update: false, remove: false, open: true })
  })

  test('programa do sistema sem npm pode ser removido: o Windows abre a lista, o Mac e o Linux só dizem como', async () => {
    const home = tmp()
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const comOllama: ExecLike = { has: () => false, which: (c: string) => (c === 'ollama' ? '/usr/bin/ollama' : null), tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, comOllama), exec: comOllama })
    const prog = (await scan(loadCatalog(ctx).cat)).entries.find((e) => e.key === 'program:ollama')!
    expect(prog.npm).toBeUndefined()
    expect(prog.can.remove).toBe(true)
    const passos = (os: 'win' | 'mac' | 'linux', lang: 'pt' | 'en' = 'pt') =>
      createOps({ ctx: { ...ctx, os }, claude: {} as never, exec: comOllama, trash: async () => true, registry: { unmark() {} } as never }).removeSteps(prog, { lang }) as { k: string; url?: string; text?: string }[]
    expect(passos('win').map((s) => s.k)).toEqual(['header', 'open', 'note', 'fn'])
    expect(passos('win')[1]!.url).toBe('ms-settings:appsfeatures')
    for (const os of ['mac', 'linux'] as const) {
      expect(passos(os).map((s) => s.k)).toEqual(['header', 'note', 'fn'])
      // Nothing was opened: the note does not say it opened.
      expect(passos(os)[1]!.text).not.toMatch(/Abri|abro/)
      expect(passos(os, 'en')[1]!.text).not.toMatch(/opened|open it/i)
    }
    expect(passos('linux')[1]!.text).toContain('gerenciador de programas')
  })

  test('atualizar confere can.update, como ligar e remover', async () => {
    const can = { toggle: true, update: false, remove: true, open: true }
    const semRemoto = { key: 'skill:minha', source: 'skill', id: 'minha', itemId: null, kind: 'skill', name: 'minha', enabled: true, path: '/s/minha', can }
    const builtin = { key: 'plugin:x@builtin', source: 'plugin', id: 'x@builtin', itemId: null, kind: 'plugin', name: 'x', enabled: true, marketplace: 'builtin', can }
    const comRemoto = { ...semRemoto, key: 'skill:outra', id: 'outra', remote: 'https://github.com/a/b', can: { ...can, update: true } }
    const entries = [semRemoto, builtin, comRemoto]
    const fila: { targets: string[] }[] = []
    const pedidos: string[] = []
    const c = {
      index: { byId: {} },
      hw: null,
      pendingRequest: null,
      entryByKey: (k: string) => entries.find((e) => e.key === k) || null,
      ops: { updateSteps: (e: { key: string }) => (pedidos.push(e.key), [{ k: 'header', key: e.key }, { k: 'exec', file: 'git', args: ['pull'] }]) },
      versoes: { antesDeAtualizar: async () => '', naoGravado: () => null },
      jobs: { add: (j: { targets: string[] }) => (fila.push(j), { id: '1', ...j }) },
    }
    const rpc = criarRpc({ c, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<any>
    expect(await janela('update', [semRemoto.key, builtin.key])).toBeNull()
    expect(pedidos).toEqual([])
    expect(fila).toEqual([])
    await janela('update', [semRemoto.key, comRemoto.key, builtin.key])
    expect(pedidos).toEqual([comRemoto.key])
    expect(fila.map((j) => j.targets)).toEqual([[comRemoto.key]])
  })

  test('arquivo de ajustes editado à mão: valor inválido volta ao padrão', () => {
    const arq = join(tmp(), 'app-settings.json')
    writeFileSync(arq, JSON.stringify({ base: 42, notify: 'sim', lang: 'xx', theme: 'dark', autoCheck: false, autoUpdate: 1, lastCheck: { x: 1 }, placa: { vram: 'muito' }, extra: true }))
    const s = createSettings({ settingsFile: arq })
    expect(s.get()).toEqual({ lang: 'auto', theme: 'dark', base: '', autoCheck: false, notify: true, autoUpdate: false, lastCheck: null, placa: null })
    // Writing also only accepts a valid value.
    expect(s.set({ notify: 'não' as never, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })).toMatchObject({ notify: true, base: '/b', lastCheck: '2026-11-30T00:00:00.000Z' })
  })
})
