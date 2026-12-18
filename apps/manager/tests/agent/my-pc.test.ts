// My PC in the agent: the detection thread measures the base folder, fails with a reason and does not run twice at the same time.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Hardware } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = (p = 'sa-meu-pc-') => tempFolder(p)

/**
 * Agent with fake threads in a temporary folder. `hw` is the body of hw-worker.mjs: it gets `workerData` and `post`, and each
 * started thread leaves a line in `inicios`.
 */
function setup(hw: string, usage = "post({ type: 'done', totals: {} })") {
  const home = tmp()
  const here = tmp('sa-threads-')
  const starts = join(here, 'inicios.txt')
  writeFileSync(starts, '')
  const head = `import { parentPort, workerData } from 'node:worker_threads'\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(starts)}, 'x')\nconst post = (m) => parentPort.postMessage(m)\n`
  writeFileSync(join(here, 'hw-worker.mjs'), head + hw)
  writeFileSync(join(here, 'usage-worker.mjs'), head + usage)
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const eventos: { ev: string; data: unknown }[] = []
  const c = createController({
    ctx,
    here,
    settings,
    registry: createRegistry(ctx),
    lang: () => 'pt',
    version: '0.0.0',
    emit: (ev, data) => void eventos.push({ ev, data }),
    fetch: async () => {
      throw new Error('sem rede')
    },
    openUrl: () => undefined,
    trash: async () => false,
  })
  const rpc = createRpc({ c, ctx, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const janela = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<any>
  const trocarHw = (body: string) => writeFileSync(join(here, 'hw-worker.mjs'), head + body)
  return { c, ctx, settings, eventos, janela, trocarHw, inicios: () => readFileSync(starts, 'utf8').length }
}

/** Changing the base folder detects again in a thread; with the machine busy (the whole suite next to other tests), this takes over 1 s. */
const DETECTION = 10_000

const PC_OK = "{ os: 'linux', brand: 'nvidia', vram: 4, ram: 16, name: 'GeForce', source: 'teste', approx: true, note: '' }"
/** Returns the folder the agent asked to measure in place of the number, to check it. */
const BASE_ECHO = `post({ pc: ${PC_OK}, prereqs: {}, freeDisk: 1, base: workerData.base })`

describe('My PC in the agent', () => {
  test('detection receives the base folder, and changing the base folder detects again with it', async () => {
    const { c, ctx, janela, eventos } = setup(BASE_ECHO)
    const hw = (await c.detectHw()) as Hardware & { base: string }
    expect(hw.base).toBe(ctx.base)
    const other = join(tmp(), 'outro-disco')
    mkdirSync(other)
    await janela('settings', { base: other })
    await expect.poll(() => (c.hw as Hardware & { base: string } | null)?.base, { timeout: DETECTION }).toBe(other)
    expect(eventos.filter((e) => e.ev === 'hw').length).toBe(2)
  })

  test('the GPU reported in My PC goes over the detected one, in the agent PC and in the hw event', async () => {
    const { c, settings, janela, eventos } = setup(BASE_ECHO)
    await c.detectHw()
    await janela('settings', { reportedGpu: { vram: 12 } })
    expect(c.hw?.pc).toMatchObject({ brand: 'nvidia', vram: 12, approx: false })
    expect(eventos.at(-1)).toMatchObject({ ev: 'hw', data: { pc: { vram: 12 } } })
    expect(await c.detectHw()).toMatchObject({ pc: { vram: 12 } })
    // A value that the terminal's --gpu and --vram reject does not get in.
    for (const bad of [{ gpu: 'voodoo' }, { vram: 2000 }, { vram: '8' }, { ram: 8 }, 'nvidia']) await janela('settings', { reportedGpu: bad })
    expect(settings.get().reportedGpu).toEqual({ vram: 12 })
    await janela('settings', { reportedGpu: { gpu: 'none' } })
    expect(c.hw?.pc).toMatchObject({ brand: 'none', vram: 0, source: 'informado' })
    await janela('settings', { reportedGpu: null })
    expect(c.hw?.pc).toMatchObject({ brand: 'nvidia', vram: 4, approx: true })
  })

  test('a thread that throws or exits silently: the PC comes with the reason and the previous read, never null', async () => {
    const { c, trocarHw, eventos } = setup("throw new Error('placa travou')")
    const empty = await c.detectHw()
    expect(empty).toMatchObject({ pc: null, prereqs: {}, error: { reason: 'placa travou' } })
    expect(eventos.at(-1)).toMatchObject({ ev: 'hw', data: { error: { reason: 'placa travou' } } })
    trocarHw(BASE_ECHO)
    const ok = await c.detectHw(true)
    expect(ok?.error).toBeUndefined()
    expect(ok?.pc?.brand).toBe('nvidia')
    trocarHw('process.exit(3)')
    const dropped = await c.detectHw(true)
    // Only the code: the text is built in the window, in its language.
    expect(dropped).toMatchObject({ pc: { brand: 'nvidia', vram: 4 }, error: { code: 3 } })
    expect(dropped?.error?.reason).toBeUndefined()
  })

  test('requests during a detection wait for the same thread; changing the base folder midway detects again afterwards', async () => {
    const SLOW = `setTimeout(() => post({ pc: ${PC_OK}, prereqs: {}, freeDisk: 1, base: workerData.base }), 300)`
    const { c, ctx, janela, inicios } = setup(SLOW)
    const start = c.detectHw()
    const click = c.detectHw(true)
    const windowOpened = c.detectHw()
    const [a, b, d] = await Promise.all([start, click, windowOpened])
    expect(inicios()).toBe(1)
    expect(b).toBe(a)
    expect(d).toBe(a)
    // After it finishes, "Detectar de novo" runs another one.
    await c.detectHw(true)
    expect(inicios()).toBe(2)
    const running = c.detectHw(true)
    const other = join(tmp(), 'outra-base')
    mkdirSync(other)
    await janela('settings', { base: other })
    await running
    await expect.poll(() => inicios(), { timeout: DETECTION }).toBe(4)
    await expect.poll(() => (c.hw as (Hardware & { base: string }) | null)?.base, { timeout: DETECTION }).toBe(other)
    expect(ctx.base).toBe(other)
  })

  test('a detection made before the login shell PATH does not count after it arrives', async () => {
    const PATH_ECHO = `setTimeout(() => post({ pc: ${PC_OK}, prereqs: {}, freeDisk: 1, path: workerData.path }), 200)`
    const { c, inicios } = setup(PATH_ECHO)
    const pathOf = (h: Hardware | null) => (h as (Hardware & { path: string }) | null)?.path
    // The window opens My PC while the start is still looking for the login shell's PATH.
    const appWindow = c.detectHw()
    c.exec.setPath('/opt/login/bin:' + c.exec.path)
    const start = await c.detectHw()
    await appWindow
    expect(inicios()).toBe(2)
    expect(pathOf(start)).toBe(c.exec.path)
    expect(pathOf(c.hw)).toBe(c.exec.path)
    // The read already finished with the previous PATH: the request without "Detectar de novo" also detects again.
    c.exec.setPath('/opt/outro/bin:' + c.exec.path)
    expect(pathOf(await c.detectHw())).toBe(c.exec.path)
    expect(inicios()).toBe(3)
    // With the same PATH and the same base folder, the existing read stays.
    await c.detectHw()
    expect(inicios()).toBe(3)
  })

  test('a usage thread that throws: refreshUsage returns null without hanging', async () => {
    const { c } = setup(BASE_ECHO, "throw new Error('histórico quebrado')")
    expect(await c.refreshUsage()).toBeNull()
  })

  test('a usage thread that dies after sending progress: the window gets the end of the read with an error', async () => {
    const { c, eventos } = setup(BASE_ECHO, "post({ type: 'progress', done: 1, total: 5 })\nthrow new Error('linha gigante')")
    expect(await c.refreshUsage()).toBeNull()
    const progress = eventos.filter((e) => e.ev === 'progress').map((e) => e.data)
    expect(progress).toEqual([
      { kind: 'usage', done: 1, total: 5 },
      { kind: 'usage', done: 0, total: 0, error: true },
    ])
    expect(eventos.some((e) => e.ev === 'usage')).toBe(false)
  })
})
