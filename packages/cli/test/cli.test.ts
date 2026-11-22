// O terminal de verdade (só leitura), os argumentos e o conector MCP.
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { encodeSetup } from '@specialist-agent/core/codes'
import { buildPlan } from '@specialist-agent/core/plan'
import { checkFlags, parseArgs, UsageError } from '../src/args.ts'
import { loadCliCatalog } from '../src/context.ts'
import { destinoAbrir } from '../src/commands/abrir.ts'
import { temNaPrevia } from '../src/commands/instalar.ts'
import { handleMessage } from '../src/mcp/server.ts'
import { createTools, expandIds, listaDeFerramentas, podar, TOOLS } from '../src/mcp/tools.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const TMP = mkdtempSync(join(tmpdir(), 'sa-cli-test-'))
const ok = (cond: unknown, msg: string) => expect(cond, msg).toBeTruthy()
const eq = (a: unknown, b: unknown, msg: string) => expect(a, msg).toEqual(b)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function throws(fn: () => unknown, msg: string, check: (e: any) => boolean = () => true) {
  let erro: unknown = null
  try {
    fn()
  } catch (e) {
    erro = e
  }
  expect(erro, msg).toBeTruthy()
  expect(check(erro), msg).toBe(true)
}
const rejects = (p: Promise<unknown>, msg: string) => expect(p, msg).rejects.toBeTruthy()

describe('terminal', () => {
  it('simulação de outro sistema usa os instaladores dele', () => {
    const { catalog } = loadCliCatalog()
    const index = indexCatalog(catalog)
    const plano = (os: 'win' | 'mac' | 'linux') => buildPlan(['kokoro', 'claude-motion'], catalog, index, { os, base: '/b', home: '/h', has: temNaPrevia(os), hasPrereq: () => false }).prereqSteps.map((s) => ('cmd' in s ? s.cmd : 'file' in s ? s.file : '')).join(' | ')
    ok(plano('linux').includes('apt-get install') && !plano('linux').includes('brew'), 'Linux: apt-get, não Homebrew')
    ok(plano('mac').includes('brew install') && !plano('mac').includes('Homebrew/install'), 'Mac: brew já instalado')
    ok(plano('win').includes('winget'), 'Windows: winget')
  })

  it('abrir com combo, código SA- e id desconhecido', () => {
    const { catalog } = loadCliCatalog()
    const canal = indexCatalog(catalog).packById['canal']!.mods
    eq(destinoAbrir(['combo:canal'], catalog), { ir: '/?instalar=' + canal.join(','), unknown: [] }, 'combo: vira os itens que o gerenciador entende')
    eq(destinoAbrir([encodeSetup(['kokoro', 'ollama'])], catalog).ir, '/?instalar=kokoro,ollama', 'código SA- vira os itens')
    eq(destinoAbrir(['olama'], catalog).unknown.map((u) => u.target), ['olama'], 'id desconhecido volta para avisar')
    eq(destinoAbrir([], catalog).ir, '/', 'sem itens abre o início')
  })

  it('argumentos', async () => {
    eq(parseArgs(['instalar', 'ollama', '--sim', '--gpu=nvidia', '--vram', '8', '-y']).flags, { sim: true, gpu: 'nvidia', vram: '8' }, 'lê opções em português e inglês')
    eq(parseArgs(['catalog', '--type', 'mod', '--all']).flags, { tipo: 'mod', todos: true }, 'apelidos em inglês')
    throws(() => parseArgs(['instalar', '--xpto']), 'opção desconhecida dá erro', (e) => e instanceof UsageError)
    throws(() => parseArgs(['catalogo', '--tipo']), 'opção sem valor dá erro', (e) => e instanceof UsageError)
  }, 120000)

  it('comandos de verdade, só leitura', async () => {
    const home = join(TMP, 'home')
    mkdirSync(home)
    const sh = (...a) => {
      const p = spawnSync(process.execPath, [MAIN, ...a], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', HOME: home, USERPROFILE: home, SPECIALIST_CATALOG_URL: '' }, timeout: 60000 })
      return { code: p.status, out: (p.stdout || '') + (p.stderr || '') }
    }
    let o = sh()
    ok(o.code === 0 && o.out.includes('catalogo') && o.out.includes('instalar'), 'sem comando mostra a ajuda')
    o = sh('ajuda', 'instalar')
    ok(o.code === 0 && o.out.includes('--simular'), 'ajuda de um comando')
    o = sh('--version')
    ok(o.code === 0 && o.out.includes('Specialist Agent'), '--version')
    o = sh('versão')
    ok(o.code === 0 && o.out.includes('Specialist Agent'), 'versão (com acento)')
    o = sh('catalogo')
    ok(o.code === 0 && o.out.includes('Catálogo do Specialist Agent') && o.out.includes('--todos'), 'catalogo lista os projetos')
    o = sh('catalog', '--type', 'mod')
    ok(o.code === 0 && o.out.includes('Mod ·') && !o.out.includes('Plugin ·'), 'catalog --type mod (inglês)')
    o = sh('catalogo', 'ollama')
    ok(o.code === 0 && o.out.includes('O que o instalador vai rodar'), 'catalogo <id> mostra o detalhe')
    o = sh('catalogo', 'ollama', '--sistema', 'win')
    ok(o.code === 0 && o.out.includes('powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://ollama.com/install.ps1 | iex"'), 'detalhe com --sistema win')
    o = sh('catalogo', '--tipo', 'xyz')
    ok(o.code === 1 && o.out.includes('não é um valor válido'), 'tipo inválido avisa')
    o = sh('combos')
    ok(o.code === 0 && o.out.includes('Combos prontos'), 'combos lista os combos')
    o = sh('packs', 'canal')
    ok(o.code === 0 && o.out.includes('SA-') && o.out.includes('Vem junto'), 'packs <id> mostra itens, dependências e código')
    o = sh('instalar', 'combo:metodo', '--simular')
    ok(o.code === 0 && o.out.includes('claude plugin install superpowers@claude-plugins-official') && o.out.includes('Simulação: nada foi instalado'), 'instalar --simular mostra os comandos e não instala')
    o = sh('instalar', 'combo:reversa-android', '--simular')
    ok(o.code === 0 && o.out.includes('Uso avançado: leia antes de instalar') && o.out.includes('Pack Apps Android por dentro') && o.out.includes('Frida:'), 'uso avançado: o aviso aparece antes de instalar')
    o = sh('instalar', 'x64dbg-mcp', '--simular', '--sistema', 'win')
    ok(o.code === 0 && o.out.includes('Rede: ') && o.out.includes('127.0.0.1'), 'uso avançado: o x64dbg-mcp avisa da rede e de como fechar')
    o = sh('instalar', 'ghidra', '--simular')
    ok(o.code === 0 && o.out.includes('Uso avançado: leia antes de instalar') && o.out.includes('Pack Programas do PC por dentro'), 'uso avançado: item só de packs marcados leva o aviso do pack')
    o = sh('instalar', 'chrome-devtools', '--simular')
    ok(o.code === 0 && !o.out.includes('Uso avançado'), 'item que também está num pack comum não leva o aviso')
    o = sh('catalogo', 'frida')
    ok(o.code === 0 && o.out.includes('[Uso avançado]') && o.out.includes('aparelho de teste'), 'catalogo <id> mostra o aviso de uso avançado')
    o = sh('install', 'ollama', 'terminal-browser', '--dry-run', '--sistema', 'win')
    ok(o.code === 0 && o.out.includes('powershell -NoProfile') && o.out.includes('Pulados neste sistema'), 'install --dry-run --sistema win')
    o = sh('instalar', encodeSetup(['kokoro']), '--simular', '--sistema', 'mac')
    ok(o.code === 0 && o.out.includes('uv pip install --torch-backend=auto "kokoro>=0.9.4" soundfile'), 'instalar com código SA-')
    o = sh('instalar', 'ollama', '--sistema', 'win')
    ok(o.code === 1 && o.out.includes('--simular'), '--sistema sem --simular é recusado')
    o = sh('instalar', 'ollama', '--sistema', currentOS(process.platform))
    ok(o.code === 1 && o.out.includes('--simular') && !o.out.includes('Plano de instalação'), '--sistema do próprio computador sem --simular também é recusado')
    o = sh('agente', 'status')
    ok(o.code === 0 && o.out.includes(join('.specialist-agent', 'logs', 'agente.log')), 'status mostra o registro com as barras do sistema')
    o = sh('abrir', 'olama')
    ok(o.code === 1 && o.out.includes('Você quis dizer: ollama'), 'abrir com id errado avisa e não liga nada')
    o = sh('instalar', 'olama', '--simular')
    ok(o.code === 1 && o.out.includes('Você quis dizer: ollama'), 'id errado sugere o certo')
    o = sh('instalar')
    ok(o.code === 1, 'instalar sem alvo avisa')
    o = sh('pc', '--gpu', 'nvidia', '--vram', '8', '--ram', '16')
    ok(o.code === 0 && o.out.includes('Rodam bem') && o.out.includes('LTX Desktop'), 'pc com placa informada')
    o = sh('doctor', '--gpu', 'none', '--ram', '8')
    ok(o.code === 0 && o.out.includes('Não rodam bem'), 'doctor (inglês) sem placa')
    o = sh('pc', '--vram', 'muito')
    ok(o.code === 1 && o.out.includes('--vram'), 'pc com --vram inválido')
    o = sh('ollama')
    ok(o.code === 1 && o.out.includes('catalogo ollama'), 'comando desconhecido que é um id dá a dica certa')
    ok(!existsSync(join(home, 'SpecialistAgent')) && !existsSync(join(home, '.specialist-agent')), 'nada foi criado na pasta do usuário')
  }, 120000)

  it('conector MCP: busca, plano e pedido para o gerenciador', async () => {
    const { catalog } = loadCliCatalog()
    const pedidos: string[][] = []
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: 'nvidia', vram: 8, ram: 16 }), pedir: async (ids) => (pedidos.push(ids), true) })
    const init: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, tools, 'v1')
    ok(init.result.protocolVersion === '2025-06-18' && init.result.capabilities.tools, 'mcp: initialize responde com tools')
    ok((await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, tools, 'v1')) === null, 'mcp: notificação não tem resposta')
    ok(((await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, tools, 'v1')) as any).result.tools.length === TOOLS.length, 'mcp: lista as ferramentas')
    ok(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'x' }, tools, 'v1')) as any).error.code === -32601, 'mcp: método desconhecido dá erro')
    const busca = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1')) as any).result.content[0].text)
    ok(busca.items.some((i) => i.id === 'roblox-studio') && busca.items.every((i) => 'security' in i), 'mcp: busca acha Roblox com o selo de segurança')
    const plano: any = await tools.install_plan({ ids: ['pack:jogos-roblox', 'nao-existe'] })
    ok(plano.items.length >= 3 && plano.unknown.includes('nao-existe') && plano.system === 'win', 'mcp: plano expande o pack e avisa id desconhecido')
    const app: any = await tools.open_in_app({ ids: ['emil'] })
    ok(app.sent && pedidos[0]?.join() === 'emil', 'mcp: manda o pedido para o gerenciador (o agente local)')
    const semAgente: any = await createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), pedir: async () => false }).open_in_app({ ids: ['emil'] })
    ok(!semAgente.sent && semAgente.message.includes('specialist-gerenciador abrir emil'), 'mcp: sem o gerenciador, explica como instalar')
    ok(((await tools.get_item({ id: 'ollama' })) as any).runsOnThisPC.verdict, 'mcp: detalhe diz se roda no PC')
    const x64: any = await tools.get_item({ id: 'x64dbg-mcp' })
    ok(x64.advancedUse === true && x64.advancedWarning.risk && x64.advancedWarning.network.includes('127.0.0.1'), 'mcp: uso avançado com o aviso de risco e de rede')
    ok(((await tools.get_item({ id: 'ollama' })) as any).advancedWarning === null, 'mcp: item comum sem aviso de uso avançado')
    const planoRev: any = await tools.install_plan({ ids: ['pack:reversa-ctf'] })
    ok(planoRev.advancedUse.packs.some((p: any) => p.id === 'reversa-ctf') && planoRev.advancedUse.items.some((i: any) => i.id === 'remnux-mcp'), 'mcp: plano traz os avisos de uso avançado')
    ok(plano.advancedUse === null, 'mcp: plano comum sem aviso de uso avançado')
    const packs: any = await tools.list_packs({})
    const jogos = packs.packs.find((p: any) => p.id === 'games-agentes')
    ok(jogos.advancedUse === true && jogos.advancedWarning === null && jogos.advancedItems.includes('universal-modder'), 'mcp: pack comum com item de uso avançado aparece marcado')
    const ghidra: any = await tools.get_item({ id: 'ghidra' })
    ok(ghidra.advancedUse === true && ghidra.advancedWarning === null && ghidra.advancedPacks.some((p: any) => p.id === 'reversa-pc'), 'mcp: item só de packs marcados traz o aviso dos packs')
    ok(expandIds(['combo:canal'], indexCatalog(catalog)).ids.length > 1, 'mcp: combo: também vira itens')
    eq(expandIds([encodeSetup(['kokoro', 'ollama'])], indexCatalog(catalog)), { ids: ['kokoro', 'ollama'], unknown: [] }, 'mcp: código SA- vira os itens')
    eq(expandIds([encodeSetup(['kokoro', 'sumiu'])], indexCatalog(catalog)), { ids: ['kokoro'], unknown: ['sumiu'] }, 'mcp: item do código fora do catálogo volta em unknown')
    eq(expandIds('ollama', indexCatalog(catalog)).ids, ['ollama'], 'mcp: um id só, como texto, não vira letras')
    const revTexto: any = await tools.install_plan({ ids: 'pack:reversa-ctf' })
    ok(revTexto.advancedUse?.packs.some((p: any) => p.id === 'reversa-ctf'), 'mcp: pack pedido como texto também leva o aviso')
    for (const ruim of [null, 42, [], 'x']) ok(((await handleMessage(ruim as any, tools, 'v1')) as any)?.error?.code === -32600, `mcp: mensagem ${JSON.stringify(ruim)} recebe erro, sem derrubar o conector`)
  })
})

describe('conector MCP: modo compacto', { timeout: 30000 }, () => {
  const { catalog } = loadCliCatalog()
  const criar = () => createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })

  it('mcp --compacto é aceito como opção', () => {
    expect(parseArgs(['mcp', '--compact']).flags).toEqual({ compacto: true })
    expect(() => checkFlags('mcp', { compacto: true })).not.toThrow()
  })

  it('tools/list curto: descrições pequenas e sem as dos parâmetros', async () => {
    const tools = criar()
    const normal: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1')
    const curto: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1', { compacto: true })
    expect(curto.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name))
    const tamanho = (x: unknown) => JSON.stringify(x).length
    expect(tamanho(curto.result.tools)).toBeLessThan(tamanho(normal.result.tools) * 0.6)
    expect(JSON.stringify(curto.result.tools)).not.toContain('"description":"Words to search')
    // O campo curta é só nosso: não vai para o cliente.
    expect(normal.result.tools.every((t: any) => Object.keys(t).sort().join() === 'description,inputSchema,name')).toBe(true)
    expect(listaDeFerramentas(true).find((t) => t.name === 'install_plan')!.description).toMatch(/advancedUse/)
  })

  it('resposta curta: sem recuo, sem nulos e sem campos vazios, mas com os avisos', async () => {
    expect(podar({ a: null, b: '', c: [], d: {}, e: false, f: 0, tip: 'x', g: { h: null, i: 1 }, securityCheck: { x: 1 } })).toEqual({ e: false, f: 0, g: { i: 1 } })
    const tools = criar()
    const chamar = (compacto: boolean) => handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1', { compacto }) as Promise<any>
    const normal = (await chamar(false)).result.content[0].text
    const curto = (await chamar(true)).result.content[0].text
    expect(curto).not.toContain('\n')
    expect(curto.length).toBeLessThan(normal.length)
    expect(JSON.parse(curto).items[0].id).toBe(JSON.parse(normal).items[0].id)
    const avancado = catalog.itens.find((m) => m.avancado)!
    const plano = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'install_plan', arguments: { ids: [avancado.id] } } }, tools, 'v1', { compacto: true })) as any).result.content[0].text)
    expect(plano.advancedUse.mustShowUser).toMatch(/explicit yes/)
  })
})
