// My PC in the agent: the detection thread measures the base folder, fails with a reason and does not run twice at the same time.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { criarRpc } from '../../src/agente/rpc'
import { createRegistry, createSettings } from '../../src/agente/store'
import type { Hardware } from '../../src/shared/types'

const tmp = (p = 'sa-meu-pc-') => mkdtempSync(join(tmpdir(), p))

/**
 * Agent with fake threads in a temporary folder. `hw` is the body of hw-worker.mjs: it gets `workerData` and `post`, and each
 * started thread leaves a line in `inicios`.
 */
function montar(hw: string, usage = "post({ type: 'done', totals: {} })") {
  const home = tmp()
  const here = tmp('sa-threads-')
  const inicios = join(here, 'inicios.txt')
  writeFileSync(inicios, '')
  const cabeca = `import { parentPort, workerData } from 'node:worker_threads'\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(inicios)}, 'x')\nconst post = (m) => parentPort.postMessage(m)\n`
  writeFileSync(join(here, 'hw-worker.mjs'), cabeca + hw)
  writeFileSync(join(here, 'usage-worker.mjs'), cabeca + usage)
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
  const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
  const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<any>
  const trocarHw = (corpo: string) => writeFileSync(join(here, 'hw-worker.mjs'), cabeca + corpo)
  return { c, ctx, settings, eventos, janela, trocarHw, inicios: () => readFileSync(inicios, 'utf8').length }
}

/** Changing the base folder detects again in a thread; with the machine busy (the whole suite next to other tests), this takes over 1 s. */
const DETECCAO = 10_000

const PC_OK = "{ os: 'linux', brand: 'nvidia', vram: 4, ram: 16, name: 'GeForce', source: 'teste', approx: true, note: '' }"
/** Returns the folder the agent asked to measure in place of the number, to check it. */
const ECO_DA_BASE = `post({ pc: ${PC_OK}, prereqs: {}, discoLivre: 1, base: workerData.base })`

describe('Meu PC no agente', () => {
  test('a detecção recebe a pasta base, e trocar a pasta base detecta de novo com ela', async () => {
    const { c, ctx, janela, eventos } = montar(ECO_DA_BASE)
    const hw = (await c.detectHw()) as Hardware & { base: string }
    expect(hw.base).toBe(ctx.base)
    const outra = join(tmp(), 'outro-disco')
    mkdirSync(outra)
    await janela('settings', { base: outra })
    await expect.poll(() => (c.hw as Hardware & { base: string } | null)?.base, { timeout: DETECCAO }).toBe(outra)
    expect(eventos.filter((e) => e.ev === 'hw').length).toBe(2)
  })

  test('a placa informada no Meu PC vai por cima da detectada, no PC do agente e no evento hw', async () => {
    const { c, settings, janela, eventos } = montar(ECO_DA_BASE)
    await c.detectHw()
    await janela('settings', { placa: { vram: 12 } })
    expect(c.hw?.pc).toMatchObject({ brand: 'nvidia', vram: 12, approx: false })
    expect(eventos.at(-1)).toMatchObject({ ev: 'hw', data: { pc: { vram: 12 } } })
    expect(await c.detectHw()).toMatchObject({ pc: { vram: 12 } })
    // A value that the terminal's --gpu and --vram reject does not get in.
    for (const ruim of [{ gpu: 'voodoo' }, { vram: 2000 }, { vram: '8' }, { ram: 8 }, 'nvidia']) await janela('settings', { placa: ruim })
    expect(settings.get().placa).toEqual({ vram: 12 })
    await janela('settings', { placa: { gpu: 'none' } })
    expect(c.hw?.pc).toMatchObject({ brand: 'none', vram: 0, source: 'informado' })
    await janela('settings', { placa: null })
    expect(c.hw?.pc).toMatchObject({ brand: 'nvidia', vram: 4, approx: true })
  })

  test('thread que lança ou sai calada: o PC vem com o motivo e a leitura anterior, nunca nulo', async () => {
    const { c, trocarHw, eventos } = montar("throw new Error('placa travou')")
    const semNada = await c.detectHw()
    expect(semNada).toMatchObject({ pc: null, prereqs: {}, erro: { motivo: 'placa travou' } })
    expect(eventos.at(-1)).toMatchObject({ ev: 'hw', data: { erro: { motivo: 'placa travou' } } })
    trocarHw(ECO_DA_BASE)
    const ok = await c.detectHw(true)
    expect(ok?.erro).toBeUndefined()
    expect(ok?.pc?.brand).toBe('nvidia')
    trocarHw('process.exit(3)')
    const caiu = await c.detectHw(true)
    // Only the code: the text is built in the window, in its language.
    expect(caiu).toMatchObject({ pc: { brand: 'nvidia', vram: 4 }, erro: { codigo: 3 } })
    expect(caiu?.erro?.motivo).toBeUndefined()
  })

  test('pedidos durante uma detecção esperam a mesma thread; trocar a pasta base no meio detecta de novo depois', async () => {
    const DEVAGAR = `setTimeout(() => post({ pc: ${PC_OK}, prereqs: {}, discoLivre: 1, base: workerData.base }), 300)`
    const { c, ctx, janela, inicios } = montar(DEVAGAR)
    const inicio = c.detectHw()
    const clique = c.detectHw(true)
    const janelaAbriu = c.detectHw()
    const [a, b, d] = await Promise.all([inicio, clique, janelaAbriu])
    expect(inicios()).toBe(1)
    expect(b).toBe(a)
    expect(d).toBe(a)
    // After it finishes, "Detectar de novo" runs another one.
    await c.detectHw(true)
    expect(inicios()).toBe(2)
    const rodando = c.detectHw(true)
    const outra = join(tmp(), 'outra-base')
    mkdirSync(outra)
    await janela('settings', { base: outra })
    await rodando
    await expect.poll(() => inicios(), { timeout: DETECCAO }).toBe(4)
    await expect.poll(() => (c.hw as (Hardware & { base: string }) | null)?.base, { timeout: DETECCAO }).toBe(outra)
    expect(ctx.base).toBe(outra)
  })

  test('detecção feita antes do PATH do shell de login não serve depois que ele chega', async () => {
    const ECO_DO_PATH = `setTimeout(() => post({ pc: ${PC_OK}, prereqs: {}, discoLivre: 1, path: workerData.path }), 200)`
    const { c, inicios } = montar(ECO_DO_PATH)
    const pathDe = (h: Hardware | null) => (h as (Hardware & { path: string }) | null)?.path
    // The window opens My PC while the start is still looking for the login shell's PATH.
    const janela = c.detectHw()
    c.exec.setPath('/opt/login/bin:' + c.exec.path)
    const inicio = await c.detectHw()
    await janela
    expect(inicios()).toBe(2)
    expect(pathDe(inicio)).toBe(c.exec.path)
    expect(pathDe(c.hw)).toBe(c.exec.path)
    // The read already finished with the previous PATH: the request without "Detectar de novo" also detects again.
    c.exec.setPath('/opt/outro/bin:' + c.exec.path)
    expect(pathDe(await c.detectHw())).toBe(c.exec.path)
    expect(inicios()).toBe(3)
    // With the same PATH and the same base folder, the existing read stays.
    await c.detectHw()
    expect(inicios()).toBe(3)
  })

  test('thread do uso que lança: refreshUsage devolve null sem travar', async () => {
    const { c } = montar(ECO_DA_BASE, "throw new Error('histórico quebrado')")
    expect(await c.refreshUsage()).toBeNull()
  })

  test('thread do uso que cai depois de mandar progresso: a janela recebe o fim da leitura com erro', async () => {
    const { c, eventos } = montar(ECO_DA_BASE, "post({ type: 'progress', done: 1, total: 5 })\nthrow new Error('linha gigante')")
    expect(await c.refreshUsage()).toBeNull()
    const progresso = eventos.filter((e) => e.ev === 'progress').map((e) => e.data)
    expect(progresso).toEqual([
      { kind: 'usage', done: 1, total: 5 },
      { kind: 'usage', done: 0, total: 0, erro: true },
    ])
    expect(eventos.some((e) => e.ev === 'usage')).toBe(false)
  })
})
