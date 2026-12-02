// Usage in the agent: the usage rule per thing (a single one), the reading of the transcripts and the index.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createClaude } from '../../src/agente/claude'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { criarRpc } from '../../src/agente/rpc'
import { createRegistry, createSettings } from '../../src/agente/store'
import * as usage from '../../src/agente/usage'
import { idleEntries, usageOf } from '../../src/interface/src/state/derived'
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

/** Agent in a fake home, with the usage thread replaced by `corpo`. Each started thread leaves a mark in `inicios`. */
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

/** Projects folder and index in a fake home. */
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
    // Claude Code deletes old histories: b's usage still counts, and c (with no day inside the index) leaves.
    rmSync(join(dir, 'b.jsonl'))
    rmSync(join(dir, 'c.jsonl'))
    u.refresh({ now: agora })
    let t = u.totals(30, agora)
    expect(t.files).toBe(2)
    expect(t.count['skill:b']).toBe(1)
    // b's days passed the index limit: b leaves.
    const depois = agora + 500 * DIA
    u.refresh({ now: depois })
    expect(u.totals(30, depois).files).toBe(1)
    // Everything deleted: the index stays empty and the screen shows "sem histórico".
    rmSync(join(dir, 'a.jsonl'))
    u.refresh({ now: depois })
    t = usage.createUsage(ctx).totals(30, depois)
    expect(t.files).toBe(0)
    expect(t.last).toEqual({})
  })
})

describe('leitura em blocos de 4 MB (R2)', () => {
  const BLOCO = 4 * 1024 * 1024
  /** Filler lines with `bytes` bytes in total, the last one ending in "\n". */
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
    // The "ç" (2 bytes) gets one byte in each block.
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
    // Key of the index written before (the name cut at the first "_") still counts for the plugin with that name.
    expect(usageOf(plugin('velho', ['x']), t)?.uses).toBe(1)
  })

  test('conector de plugin declarado sem a chave mcpServers, por caminho ou no marketplace entra no inventário e conta o uso', () => {
    const home = mkdtempSync(join(tmpdir(), 'sa-uso-plug-'))
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const claude = createClaude(ctx, {} as never)
    const escrever = (arq: string, v: unknown) => {
      mkdirSync(join(arq, '..'), { recursive: true })
      writeFileSync(arq, JSON.stringify(v))
    }
    const novo = (nome: string) => {
      const raiz = join(home, 'cache', nome)
      escrever(join(raiz, 'skills', 's', 'SKILL.md'), '')
      return raiz
    }
    // .mcp.json without the mcpServers key (the official marketplace format).
    const github = novo('github')
    escrever(join(github, '.mcp.json'), { github: { type: 'http', url: 'https://api.example/mcp' } })
    expect(claude.inventory(github).mcp).toEqual(['github'])
    // plugin.json with mcpServers as a path (text and list); a path outside the plugin folder is not read.
    const porCaminho = novo('porcaminho')
    escrever(join(porCaminho, '.claude-plugin', 'plugin.json'), { name: 'porcaminho', mcpServers: ['./conf/a.json', { b: { command: 'b' } }, '../fora.json'] })
    escrever(join(porCaminho, 'conf', 'a.json'), { mcpServers: { a: { command: 'a' } } })
    escrever(join(home, 'cache', 'fora.json'), { fora: { command: 'x' } })
    expect(claude.inventory(porCaminho).mcp.sort()).toEqual(['a', 'b'])
    const texto = novo('texto')
    escrever(join(texto, '.claude-plugin', 'plugin.json'), { mcpServers: './m.json' })
    escrever(join(texto, 'm.json'), { t: { command: 't' } })
    expect(claude.inventory(texto).mcp).toEqual(['t'])
    // Plugin with strict: false: the connectors are in the marketplace entry.
    const mkt = join(home, 'mkt')
    escrever(join(ctx.pluginsDir, 'known_marketplaces.json'), { loja: { installLocation: mkt } })
    escrever(join(mkt, '.claude-plugin', 'marketplace.json'), { plugins: [{ name: 'solto', strict: false, mcpServers: { srv: { command: 's' } } }] })
    expect(claude.inventory(novo('solto'), 'solto@loja').mcp).toEqual(['srv'])

    const ev = usage.eventsFromLine(JSON.stringify({ type: 'assistant', timestamp: '2026-11-20T15:00:00.000Z', message: { content: [{ type: 'tool_use', name: 'mcp__plugin_github_github__search', input: {} }] } }))!
    const t = totais({ [ev.keys[0]!]: 5 })
    const entrada = ent({ source: 'plugin', kind: 'plugin', id: 'github@loja', inventory: { ...claude.inventory(github), skills: ['s'] } })
    expect(usageOf(entrada, t)?.uses).toBe(5)
    expect(idleEntries([entrada], t)).toEqual([])
  })

  test('plugin sem conector lido no inventário: a chave de conector com o nome dele conta como reserva', () => {
    const t = totais({ 'plugin:gh_x_srv': 4 })
    const plugin = (id: string, mcp: string[]) => ent({ source: 'plugin', kind: 'plugin', id: id + '@mk', inventory: { skills: ['s'], commands: [], agents: [], mcp } })
    expect(usageOf(plugin('gh_x', []), t)?.uses).toBe(4)
    // With a connector in the inventory, only its key counts.
    expect(usageOf(plugin('gh_x', ['outro']), t)?.uses).toBe(0)
  })

  test('plugin: chaves com o prefixo do nome contam, e o último uso olha o índice todo, não só a janela', () => {
    const plugin = ent({ source: 'plugin', kind: 'plugin', id: 'sp@mk', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } })
    const t = totais({ 'skill:tdd': 1, 'cmd:sp:plan': 2 }, { 'agent:sp:rev': '2026-11-25' })
    expect(usageOf(plugin, t)).toEqual({ uses: 3, last: '2026-11-25' })
  })
})
