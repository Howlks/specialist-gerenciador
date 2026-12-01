// Uso no agente: a regra de uso por coisa (uma só), a leitura dos transcripts e o índice.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { criarRpc } from '../../src/agente/rpc'
import { createRegistry, createSettings } from '../../src/agente/store'
import * as usage from '../../src/agente/usage'
import { usageOf } from '../../src/interface/src/state/derived'
import type { Entry, UsageTotals } from '../../src/shared/types'

const ent = (over: Partial<Entry>): Entry => ({
  key: 'k',
  source: 'skill',
  id: 'x',
  name: 'x',
  itemId: null,
  kind: 'skill',
  enabled: true,
  can: { toggle: true, update: false, remove: true, open: true },
  ...over,
})

const totais = (count: Record<string, number>, last: Record<string, string> = {}): UsageTotals => ({
  days: 30,
  from: '2026-11-01',
  count,
  last: { ...Object.fromEntries(Object.keys(count).map((k) => [k, '2026-11-20'])), ...last },
  perDay: {},
  updatedAt: null,
  files: 1,
})

/** Agente numa casa falsa, com a thread do uso trocada por `corpo`. Cada thread iniciada deixa uma marca em `inicios`. */
function agenteComUso(corpo: string) {
  const home = mkdtempSync(join(tmpdir(), 'sa-uso-'))
  const here = mkdtempSync(join(tmpdir(), 'sa-uso-threads-'))
  const inicios = join(here, 'inicios.txt')
  writeFileSync(inicios, '')
  const cabeca = `import { parentPort, workerData } from 'node:worker_threads'\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(inicios)}, 'x')\nconst post = (m) => parentPort.postMessage(m)\n`
  writeFileSync(join(here, 'usage-worker.mjs'), cabeca + corpo)
  writeFileSync(join(here, 'hw-worker.mjs'), cabeca + 'post(null)')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const c = createController({
    ctx,
    here,
    settings,
    registry: createRegistry(ctx),
    lang: () => 'pt',
    version: '0.0.0',
    emit: () => undefined,
    fetch: async () => {
      throw new Error('sem rede')
    },
    openUrl: () => undefined,
    trash: async () => false,
  })
  const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
  const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<unknown>
  return { c, janela, inicios: () => readFileSync(inicios, 'utf8').length }
}

describe('leitura do uso no agente', () => {
  test('pedidos durante uma leitura esperam a mesma thread; depois dela, "Ler de novo" lê de novo', async () => {
    const { c, janela, inicios } = agenteComUso("setTimeout(() => post({ type: 'done', totals: { 30: { files: 1 } } }), 300)")
    const inicio = c.refreshUsage()
    const clique = janela('usage', true)
    const outro = c.refreshUsage()
    const [a, b, d] = await Promise.all([inicio, clique, outro])
    expect(inicios()).toBe(1)
    expect(b).toBe(a)
    expect(d).toBe(a)
    await janela('usage', true)
    expect(inicios()).toBe(2)
  })
})

const DIA = 864e5
const linha = (skill: string, quando: number) =>
  JSON.stringify({ type: 'assistant', timestamp: new Date(quando).toISOString(), message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } }) + '\n'

/** Pasta de projetos e índice numa casa falsa. */
function historico() {
  const raiz = mkdtempSync(join(tmpdir(), 'sa-uso-hist-'))
  const ctx = { projectsDir: join(raiz, 'projects'), usageFile: join(raiz, 'usage.json') }
  const dir = join(ctx.projectsDir, '-proj')
  mkdirSync(dir, { recursive: true })
  return { ctx, dir }
}

describe('índice do uso', () => {
  test('transcript apagado fica no índice enquanto tem dias de uso; sem dias, sai e deixa de contar como arquivo', () => {
    const { ctx, dir } = historico()
    const agora = Date.now()
    writeFileSync(join(dir, 'a.jsonl'), linha('a', agora - DIA))
    writeFileSync(join(dir, 'b.jsonl'), linha('b', agora - DIA))
    writeFileSync(join(dir, 'c.jsonl'), linha('c', agora - 410 * DIA))
    const u = usage.createUsage(ctx)
    u.refresh({ now: agora })
    expect(u.totals(30, agora).files).toBe(3)
    // O Claude Code apaga históricos antigos: o uso de b continua contando, e c (sem dia dentro do índice) sai.
    rmSync(join(dir, 'b.jsonl'))
    rmSync(join(dir, 'c.jsonl'))
    u.refresh({ now: agora })
    let t = u.totals(30, agora)
    expect(t.files).toBe(2)
    expect(t.count['skill:b']).toBe(1)
    // Os dias de b passaram do limite do índice: b sai.
    const depois = agora + 500 * DIA
    u.refresh({ now: depois })
    expect(u.totals(30, depois).files).toBe(1)
    // Tudo apagado: o índice fica vazio e a tela mostra "sem histórico".
    rmSync(join(dir, 'a.jsonl'))
    u.refresh({ now: depois })
    t = usage.createUsage(ctx).totals(30, depois)
    expect(t.files).toBe(0)
    expect(t.last).toEqual({})
  })
})

describe('leitura em blocos de 4 MB (R2)', () => {
  const BLOCO = 4 * 1024 * 1024
  /** Linhas de enchimento com `bytes` bytes no total, a última terminando em "\n". */
  const enchimento = (bytes: number) => {
    const uma = '{"type":"x","p":"' + 'a'.repeat(1000) + '"}\n'
    const n = Math.floor(bytes / uma.length) - 1
    const resto = bytes - n * uma.length
    return uma.repeat(n) + '{"type":"x","p":"' + 'a'.repeat(resto - 20) + '"}\n'
  }

  test('caractere de vários bytes cortado na divisa do bloco não vira caractere de substituição', () => {
    const { ctx, dir } = historico()
    const agora = Date.now()
    const alvo = linha('açaí', agora - DIA)
    // O "ç" (2 bytes) fica com um byte em cada bloco.
    const antes = Buffer.byteLength(alvo.slice(0, alvo.indexOf('ç')))
    const pad = enchimento(BLOCO - 1 - antes)
    expect(Buffer.byteLength(pad) + antes).toBe(BLOCO - 1)
    writeFileSync(join(dir, 's.jsonl'), pad + alvo)
    const u = usage.createUsage(ctx)
    u.refresh({ now: agora })
    expect(Object.keys(u.totals(30, agora).count)).toEqual(['skill:açaí'])
  })

  test('linha sem fim cortada na divisa: o offset gravado é o começo dela, e a linha conta uma vez quando termina', () => {
    const { ctx, dir } = historico()
    const agora = Date.now()
    const alvo = linha('açaí', agora - DIA)
    const corte = alvo.indexOf('í') + 1
    const antes = Buffer.byteLength(alvo.slice(0, alvo.indexOf('ç')))
    const pad = enchimento(BLOCO - 1 - antes)
    const arq = join(dir, 's.jsonl')
    writeFileSync(arq, pad + alvo.slice(0, corte))
    const u = usage.createUsage(ctx)
    u.refresh({ now: agora })
    const indice = JSON.parse(readFileSync(ctx.usageFile, 'utf8'))
    expect(indice.files[arq].offset).toBe(Buffer.byteLength(pad))
    writeFileSync(arq, pad + alvo)
    u.refresh({ now: agora })
    expect(u.totals(30, agora).count).toEqual({ 'skill:açaí': 1 })
  })
})

describe('uso por coisa instalada (R9, R10)', () => {
  test('a regra existe uma vez só: o agente não tem outra cópia', () => {
    expect(Object.keys(usage)).not.toContain('usageForEntry')
  })

  test('pasta, programa e marcado não têm uso; skill solta soma skill e comando; conector pelo nome', () => {
    const t = totais({ 'skill:minha': 2, 'cmd:minha': 1, 'mcp:play': 3 })
    for (const source of ['folder', 'program', 'manual'] as const) expect(usageOf(ent({ source, id: 'minha' }), t), source).toBeNull()
    expect(usageOf(ent({ source: 'skill', id: 'minha' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
    expect(usageOf(ent({ source: 'mcp', id: 'play', kind: 'mcp' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
  })

  test('conector de plugin com "_" no nome do plugin conta para ele, e não para o plugin com o começo do nome', () => {
    const at = '2026-11-20T15:00:00.000Z'
    const ev = usage.eventsFromLine(JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'mcp__plugin_meu_plugin_srv__buscar', input: {} }] } }))!
    expect(ev.keys).toEqual(['plugin:meu_plugin_srv'])
    const t = totais({ [ev.keys[0]!]: 2, 'plugin:velho': 1 })
    const plugin = (id: string, mcp: string[]) => ent({ source: 'plugin', kind: 'plugin', id: id + '@mk', inventory: { skills: [], commands: [], agents: [], mcp } })
    expect(usageOf(plugin('meu_plugin', ['srv']), t)?.uses).toBe(2)
    expect(usageOf(plugin('meu', ['srv']), t)?.uses).toBe(0)
    // Chave do índice gravado antes (o nome cortado no primeiro "_") segue contando para o plugin com esse nome.
    expect(usageOf(plugin('velho', ['x']), t)?.uses).toBe(1)
  })

  test('plugin: chaves com o prefixo do nome contam, e o último uso olha o índice todo, não só a janela', () => {
    const plugin = ent({ source: 'plugin', kind: 'plugin', id: 'sp@mk', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } })
    const t = totais({ 'skill:tdd': 1, 'cmd:sp:plan': 2 }, { 'agent:sp:rev': '2026-11-25' })
    expect(usageOf(plugin, t)).toEqual({ uses: 3, last: '2026-11-25' })
  })
})
