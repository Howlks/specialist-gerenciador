// The real terminal (read only), Pro without internet, the arguments and the MCP connector.
import { describe, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKILLS_AGENT } from '@specialist-agent/core/ai-recipe'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { SECURITY_LABELS, securityLabel } from '@specialist-agent/core/filters'
import { currentOS } from '@specialist-agent/core/hardware'
import { encodeSetup } from '@specialist-agent/core/codes'
import { buildPlan } from '@specialist-agent/core/plan'
import { AIS, AI_NAME, type Ai } from 'specialist-context'
import { parseArgs, UsageError } from '../src/args.ts'
import { loadCliCatalog } from '../src/context.ts'
import { openDestination } from '../src/commands/open.ts'
import { hasInPreview } from '../src/commands/install.ts'
import { langOf } from '../src/lang.ts'
import { handleMessage } from '../src/mcp/server.ts'
import { askManager, createTools, expandIds, MAX_REQUEST_IDS, prune, TOOLS, type AgentProbes } from '../src/mcp/tools.ts'
import { SECURITY_LABEL_NOTES } from '@specialist-agent/core/mcp-catalog'
import { proOwner } from '../src/pro/owner.ts'
import { buyUrl, copyPackFiles, DEFAULT_PRO_REPO, listPacks, planPackCopy, proRepo, proRepoOf, SUPPORT_URL } from '../src/pro/repo.ts'
import { tempFolder } from './temp-folder.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const TMP = tempFolder('sa-cli-test-')
const ok = (cond: unknown, msg: string) => expect(cond, msg).toBeTruthy()
const eq = (a: unknown, b: unknown, msg: string) => expect(a, msg).toEqual(b)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function throws(fn: () => unknown, msg: string, check: (e: any) => boolean = () => true) {
  let error: unknown = null
  try {
    fn()
  } catch (e) {
    error = e
  }
  expect(error, msg).toBeTruthy()
  expect(check(error), msg).toBe(true)
}
const rejects = (p: Promise<unknown>, msg: string) => expect(p, msg).rejects.toBeTruthy()

describe('terminal', () => {
  it('mcp: the catalog tools call the seal an analysis, never a verification', () => {
    for (const name of ['search_catalog', 'get_item']) {
      const d = TOOLS.find((t) => t.name === name)!.description
      expect(d, name).toMatch(/security analysis/)
      expect(d, name).not.toMatch(/verified|verify|security check|safe|guarantee/i)
    }
    // The search names the label next to the seal (security-phase-2 R13).
    expect(TOOLS.find((t) => t.name === 'search_catalog')!.description).toMatch(/securityLabel/)
  })

  it('mcp: the label next to the seal on every card, what it means in get_item, in the connector language (security-phase-2 R13, R15)', async () => {
    const catalog = structuredClone(loadCliCatalog().catalog)
    const base = { catalog, os: 'win' as const, detect: () => ({ os: 'win' as const, brand: '', vram: null, ram: null }) }
    const security = (over: object = {}) => ({ level: 'ok', checkedAt: '2026-11-01', checks: [{ id: 'conteudo', ok: true }], findings: [], ...over })
    const ollama = catalog.items.find((m) => m.id === 'ollama')!
    const en = createTools({ ...base, lang: 'en' })
    const pt = createTools({ ...base, lang: 'pt' })
    // Every card of a search carries the core's label: null without an analysis.
    const search: any = await en.search_catalog({ query: 'mcp', limit: 30 })
    ok(search.items.length > 5, 'a search with cards')
    for (const card of search.items) eq(card.securityLabel, securityLabel(catalog.items.find((m) => m.id === card.id)), `${card.id}: the core label`)
    delete (ollama as { security?: unknown }).security
    const none: any = await en.get_item({ id: 'ollama' })
    eq([none.securityLabel, none.securityLabelNote], [null, null], 'no analysis, no label and no note')
    Object.assign(ollama, { security: security({ reviewed: { level: 'ok', blocked: true } }) })
    const blocked: any = await en.get_item({ id: 'ollama' })
    eq(blocked.securityLabel, 'blocked', 'curation blocked it')
    eq(blocked.securityLabelNote, SECURITY_LABEL_NOTES.blocked.en, 'the note in English')
    eq(((await pt.get_item({ id: 'ollama' })) as any).securityLabelNote, SECURITY_LABEL_NOTES.blocked.pt, 'the note in Portuguese')
    Object.assign(ollama, { security: security({ level: 'risk' }) })
    eq(((await en.get_item({ id: 'ollama' })) as any).securityLabel, 'risk', 'risk is the effective level')
    // The compact answer keeps the label and its note.
    const short: any = prune(await en.get_item({ id: 'ollama' }))
    eq([short.securityLabel, typeof short.securityLabelNote], ['risk', 'string'], 'compact keeps the label')
    // A note for each label, in both languages, never promising safety.
    for (const label of SECURITY_LABELS) {
      for (const lang of ['pt', 'en'] as const) {
        const note = SECURITY_LABEL_NOTES[label][lang]
        ok(note.trim().length > 10, `${label} ${lang}: a note`)
        expect(note, `${label} ${lang}`).not.toMatch(/\b(seguro|segura|seguros|seguras|safe|secure|verified|guarantee)\b/i)
        // The compact answer drops securityCheck and tip: a note never sends the agent to them.
        expect(note, `${label} ${lang}`).not.toMatch(/securityCheck|\btip\b/)
      }
    }
    // A copy of the whole catalog and searches over it: under 1 s alone, over the default 5 s under the full check.
  }, 30000)

  it('mcp: a blocked item is never offered: install_plan skips it and names it, open_in_app does not send it (security-phase-2 R13)', async () => {
    const catalog = structuredClone(loadCliCatalog().catalog)
    const ollama = catalog.items.find((m) => m.id === 'ollama')!
    Object.assign(ollama, { security: { level: 'ok', checks: [], findings: [], reviewed: { blocked: true, note: 'motivo', noteEn: 'reason' } } })
    const sent: string[][] = []
    // No real probe of this computer's commands: each one starts a process, and the blocked rule does not depend on them.
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), request: async (ids) => (sent.push(ids), true), has: () => false, hasPrereq: () => false })
    const plan: any = await tools.install_plan({ ids: ['ollama', 'emil'] })
    expect(plan.items.find((it: any) => it.id === 'ollama')).toMatchObject({ status: 'skip', steps: [] })
    expect(plan.blocked).toMatchObject({ items: [{ id: 'ollama', note: 'reason' }] })
    expect(plan.blocked.mustShowUser).not.toMatch(/\b(safe|secure)\b/i)
    expect(plan.howToInstall).toMatch(/install emil$/)
    const app: any = await tools.open_in_app({ ids: ['ollama', 'emil'] })
    expect([app.sent, app.ids, app.blocked]).toEqual([true, ['emil'], ['ollama']])
    expect(sent).toEqual([['emil']])
    const only: any = await tools.open_in_app({ ids: ['ollama'] })
    expect(only).toMatchObject({ error: expect.stringMatching(/blocked/), blocked: ['ollama'] })
    expect(sent).toHaveLength(1)
    // Without a blocked item, no blocked field.
    expect(((await tools.install_plan({ ids: ['emil'] })) as any).blocked).toBeNull()
    // A blocked item pulled in as a dependency is named too, while the item asked for stays installable.
    Object.assign(catalog.items.find((m) => m.id === 'emil')!, { deps: ['ollama'] })
    const dep: any = await tools.install_plan({ ids: ['emil'] })
    expect([dep.blocked?.items.map((it: any) => it.id), dep.howToInstall]).toEqual([['ollama'], expect.stringMatching(/install emil$/)])
    // A copy of the whole catalog and three plans over it.
  }, 30000)

  it('pro (offline)', async () => {
    eq(DEFAULT_PRO_REPO, '', 'sem conta patrocinada no código, o Pro não tem repositório')
    throws(() => proRepo({}), 'sem conta patrocinada, o Pro fica fechado', (e) => /ainda não abriu/.test(e.message))
    eq(proRepoOf('Howlks'), 'Howlks/specialist-agent-pro', 'o repositório do Pro fica na conta patrocinada')
    eq(proOwner({ funding: { githubSponsors: 'Howlks' } }), '', 'Sponsors só para doações não abre o Pro')
    eq(proOwner({ funding: { githubSponsors: 'Howlks' }, pro: { enabled: true } }), 'Howlks', 'com pro.enabled, o Pro usa a conta patrocinada')
    eq(proOwner({ funding: { githubSponsors: 'x; y' }, pro: { enabled: true } }), '', 'conta estranha não abre o Pro')
    eq(proOwner(JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data', 'config.json'), 'utf8'))), '', 'o config do repositório vem com o Pro desligado')
    eq(proRepo({ SPECIALIST_PRO_REPO: 'outra/conta' }), 'outra/conta', 'SPECIALIST_PRO_REPO troca o repositório')
    throws(() => proRepo({ SPECIALIST_PRO_REPO: 'x; rm -rf /' }), 'recusa repositório estranho')
    eq(buyUrl({ SPECIALIST_PRO_URL: 'https://loja.exemplo/pro' }), 'https://loja.exemplo/pro', 'link de compra opcional')
    eq(buyUrl({ SPECIALIST_PRO_URL: 'javascript:alert(1)' }), null, 'recusa link de compra estranho')
    eq(buyUrl({ SPECIALIST_PRO_URL: 'http://loja.exemplo/pro' }), null, 'the buy link is https only')
    ok(SUPPORT_URL === 'https://specialistagent.com.br/support', 'link da página de apoio')
    const proDir = join(TMP, 'pro')
    const put = (p, content) => {
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, content)
    }
    put(join(proDir, 'packs', 'pix', 'agents', 'pix.md'), 'agente pix v2')
    put(join(proDir, 'packs', 'pix', 'skills', 'cobranca', 'SKILL.md'), 'skill cobranca')
    put(join(proDir, 'packs', 'pix', 'pack.json'), JSON.stringify({ descricao: 'Pix e Asaas' }))
    put(join(proDir, 'packs', 'lgpd', 'agents', 'lgpd.md'), 'agente lgpd')
    put(join(proDir, 'packs', 'lgpd', 'agents', 'pix.md'), 'pix do lgpd')
    mkdirSync(join(proDir, 'packs', 'vazio'), { recursive: true })
    let linked = false
    try {
      symlinkSync('/etc/hosts', join(proDir, 'packs', 'pix', 'agents', 'atalho.md'))
      linked = true
    } catch {}
    const packs = listPacks(proDir)
    eq(packs.map((p) => p.name), ['lgpd', 'pix'], 'lista só pacotes com agents/ ou skills/')
    eq(packs.find((p) => p.name === 'pix')!.description, 'Pix e Asaas', 'lê a descrição do pack.json')
    const project = join(TMP, 'projeto')
    put(join(project, '.claude', 'agents', 'pix.md'), 'meu agente pix editado')
    put(join(project, '.claude', 'skills', 'cobranca', 'SKILL.md'), 'skill cobranca')
    let files = planPackCopy([packs.find((p) => p.name === 'pix')!], project)
    eq(files.map((f) => f.state).sort(), ['conflict', 'same'], 'separa arquivo igual de arquivo diferente')
    if (linked) ok(!files.some((f) => f.rel.endsWith('atalho.md')), 'atalhos (links) não são copiados')
    let res = await copyPackFiles(files, async () => 'no')
    eq(readFileSync(join(project, '.claude', 'agents', 'pix.md'), 'utf8'), 'meu agente pix editado', 'sem permissão, não substitui')
    eq([res.kept.length, res.same.length, res.copied.length], [1, 1, 0], 'resumo sem substituir')
    files = planPackCopy(packs, project)
    ok(files.filter((f) => f.rel.endsWith('pix.md')).length === 2, 'dois pacotes com o mesmo arquivo aparecem')
    const asked: string[] = []
    res = await copyPackFiles(files, async (f) => {
      asked.push(f.rel)
      return 'all' as const
    })
    eq(asked.length, 1, '"todos" responde de uma vez')
    eq(readFileSync(join(project, '.claude', 'agents', 'lgpd.md'), 'utf8'), 'agente lgpd', 'copia arquivo novo')
    eq(readFileSync(join(project, '.claude', 'agents', 'pix.md'), 'utf8'), 'agente pix v2', 'com "todos", substitui o que já existia')
  }, 120000)

  it('simulating another system uses its installers', () => {
    const { catalog } = loadCliCatalog()
    const index = indexCatalog(catalog)
    const plan = (os: 'win' | 'mac' | 'linux') => buildPlan(['kokoro', 'claude-motion'], catalog, index, { os, base: '/b', home: '/h', has: hasInPreview(os), hasPrereq: () => false }).prereqSteps.map((s) => ('cmd' in s ? s.cmd : 'file' in s ? s.file : '')).join(' | ')
    ok(plan('linux').includes('apt-get install') && !plan('linux').includes('brew'), 'Linux: apt-get, não Homebrew')
    ok(plan('mac').includes('brew install') && !plan('mac').includes('Homebrew/install'), 'Mac: brew já instalado')
    ok(plan('win').includes('winget'), 'Windows: winget')
  })

  it('open with a combo, an SA- code and an unknown id', () => {
    const { catalog } = loadCliCatalog()
    const channel = indexCatalog(catalog).packById['canal']!.mods
    eq(openDestination(['combo:canal'], catalog), { goTo: '/?install=' + channel.join(',') + '&from=terminal', unknown: [] }, 'combo: vira os itens que o gerenciador entende')
    eq(openDestination([encodeSetup(['kokoro', 'ollama'])], catalog).goTo, '/?install=kokoro,ollama&from=terminal', 'código SA- vira os itens')
    eq(openDestination(['olama'], catalog).unknown.map((u) => u.target), ['olama'], 'id desconhecido volta para avisar')
    eq(openDestination([], catalog).goTo, '/', 'sem itens abre o início')
  })

  it('arguments', async () => {
    eq(parseArgs(['install', 'ollama', '--yes', '--gpu=nvidia', '--vram', '8', '-y']).flags, { yes: true, gpu: 'nvidia', vram: '8' }, 'lê opções, com valor colado ou separado')
    eq(parseArgs(['catalog', '--type', 'mod', '--all']).flags, { type: 'mod', all: true }, 'opções em inglês')
    throws(() => parseArgs(['install', '--xpto']), 'opção desconhecida dá erro', (e) => e instanceof UsageError)
    throws(() => parseArgs(['catalog', '--type']), 'opção sem valor dá erro', (e) => e instanceof UsageError)
  }, 120000)

  // 31 real runs of the terminal, each a Node start that loads the catalog: they run a few at a time, and the limit is
  // sized for a busy machine (about 45 s one after the other on an idle Windows machine).
  it('real commands, read only', async () => {
    const home = join(TMP, 'home')
    mkdirSync(home)
    type Run = { code: number | null; out: string }
    const sh = (a: string[]) =>
      new Promise<Run>((done) => {
        const p = spawn(process.execPath, [MAIN, ...a], { env: { ...process.env, NO_COLOR: '1', HOME: home, USERPROFILE: home, SPECIALIST_CATALOG_URL: '' }, timeout: 60000 })
        let stdout = ''
        let stderr = ''
        p.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d))
        p.stderr.setEncoding('utf8').on('data', (d: string) => (stderr += d))
        p.on('error', (e) => done({ code: null, out: stdout + stderr + String(e) }))
        p.on('close', (code) => done({ code, out: stdout + stderr }))
      })
    // Each command, what its output must show, and what it checks. The commands only read, so the order does not matter.
    const cases: [string[], (o: Run) => boolean, string][] = [
      [[], (o) => o.code === 0 && o.out.includes('catalog') && o.out.includes('install'), 'sem comando mostra a ajuda'],
      [['help', 'install'], (o) => o.code === 0 && o.out.includes('--dry-run'), 'ajuda de um comando'],
      [['--version'], (o) => o.code === 0 && o.out.includes('Specialist Agent'), '--version'],
      [['version'], (o) => o.code === 0 && o.out.includes('Specialist Agent'), 'version'],
      [['catalog'], (o) => o.code === 0 && o.out.includes('Catálogo do Specialist Agent') && o.out.includes('--all'), 'catalog lista os projetos'],
      [['catalog', '--type', 'mod'], (o) => o.code === 0 && o.out.includes('Mod ·') && !o.out.includes('Plugin ·'), 'catalog --type mod'],
      [['catalog', 'ollama'], (o) => o.code === 0 && o.out.includes('O que o instalador vai rodar'), 'catalog <id> mostra o detalhe'],
      [['catalog', 'ollama', '--os', 'win'], (o) => o.code === 0 && o.out.includes('powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://ollama.com/install.ps1 | iex"'), 'detalhe com --os win'],
      [['catalog', '--type', 'xyz'], (o) => o.code === 1 && o.out.includes('não é um valor válido'), 'tipo inválido avisa'],
      [['combos'], (o) => o.code === 0 && o.out.includes('Combos prontos'), 'combos lista os combos'],
      [['packs', 'canal'], (o) => o.code === 0 && o.out.includes('SA-') && o.out.includes('Vem junto'), 'packs <id> mostra itens, dependências e código'],
      [['install', 'combo:metodo', '--dry-run'], (o) => o.code === 0 && o.out.includes('claude plugin install superpowers@claude-plugins-official') && o.out.includes('Simulação: nada foi instalado'), 'install --dry-run mostra os comandos e não instala'],
      [['install', 'combo:reversa-android', '--dry-run'], (o) => o.code === 0 && o.out.includes('Uso avançado: leia antes de instalar') && o.out.includes('Pack Apps Android por dentro') && o.out.includes('Frida:'), 'uso avançado: o aviso aparece antes de instalar'],
      [['install', 'x64dbg-mcp', '--dry-run', '--os', 'win'], (o) => o.code === 0 && o.out.includes('Rede: ') && o.out.includes('127.0.0.1'), 'uso avançado: o x64dbg-mcp avisa da rede e de como fechar'],
      [['install', 'ghidra', '--dry-run'], (o) => o.code === 0 && o.out.includes('Uso avançado: leia antes de instalar') && o.out.includes('Pack Programas do PC por dentro'), 'uso avançado: item só de packs marcados leva o aviso do pack'],
      [['install', 'chrome-devtools', '--dry-run'], (o) => o.code === 0 && !o.out.includes('Uso avançado'), 'item que também está num pack comum não leva o aviso'],
      [['catalog', 'frida'], (o) => o.code === 0 && o.out.includes('[Uso avançado]') && o.out.includes('aparelho de teste'), 'catalog <id> mostra o aviso de uso avançado'],
      [['install', 'ollama', 'terminal-browser', '--dry-run', '--os', 'win'], (o) => o.code === 0 && o.out.includes('powershell -NoProfile') && o.out.includes('Pulados neste sistema'), 'install --dry-run --os win'],
      [['install', encodeSetup(['kokoro']), '--dry-run', '--os', 'mac'], (o) => o.code === 0 && o.out.includes('uv pip install --torch-backend=auto "kokoro>=0.9.4" soundfile'), 'install com código SA-'],
      [['install', 'ollama', '--os', 'win'], (o) => o.code === 1 && o.out.includes('--dry-run'), '--os sem --dry-run é recusado'],
      [['install', 'ollama', '--os', currentOS(process.platform)], (o) => o.code === 1 && o.out.includes('--dry-run') && !o.out.includes('Plano de instalação'), '--os do próprio computador sem --dry-run também é recusado'],
      [['agent', 'status'], (o) => o.code === 0 && o.out.includes(join('.specialist-agent', 'logs', 'agent.log')), 'status mostra o registro com as barras do sistema'],
      [['open', 'olama'], (o) => o.code === 1 && o.out.includes('Você quis dizer: ollama'), 'open com id errado avisa e não liga nada'],
      [['install', 'olama', '--dry-run'], (o) => o.code === 1 && o.out.includes('Você quis dizer: ollama'), 'id errado sugere o certo'],
      [['install'], (o) => o.code === 1, 'install sem alvo avisa'],
      [['pc', '--gpu', 'nvidia', '--vram', '8', '--ram', '16'], (o) => o.code === 0 && o.out.includes('Rodam bem') && o.out.includes('LTX Desktop'), 'pc com placa informada'],
      [['doctor', '--gpu', 'none', '--ram', '8'], (o) => o.code === 0 && o.out.includes('Não rodam bem'), 'doctor sem placa'],
      [['pc', '--vram', 'muito'], (o) => o.code === 1 && o.out.includes('--vram'), 'pc com --vram inválido'],
      [['pro'], (o) => o.code === 0 && o.out.includes('ainda não disponível') && o.out.split('\n').some((l) => l.trim() === 'https://specialistagent.com.br/support'), 'pro diz que ainda não abriu e leva para o apoio'],
      [['pro', 'xpto'], (o) => o.code === 1, 'pro com subcomando errado'],
      [['ollama'], (o) => o.code === 1 && o.out.includes('catalog ollama'), 'comando desconhecido que é um id dá a dica certa'],
    ]
    const runs: Run[] = new Array(cases.length)
    let next = 0
    const worker = async () => {
      while (next < cases.length) {
        const i = next++
        runs[i] = await sh(cases[i]![0])
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker))
    cases.forEach(([, check, msg], i) => ok(check(runs[i]!), msg))
    ok(!existsSync(join(home, 'SpecialistAgent')) && !existsSync(join(home, '.specialist-agent')), 'nada foi criado na pasta do usuário')
  }, 300000)

  it('MCP connector: search, plan and request to the manager', async () => {
    const { catalog } = loadCliCatalog()
    const requests: string[][] = []
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: 'nvidia', vram: 8, ram: 16 }), request: async (ids) => (requests.push(ids), true), has: () => false, hasPrereq: () => false })
    const init: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, tools, 'v1')
    ok(init.result.protocolVersion === '2025-06-18' && init.result.capabilities.tools, 'mcp: initialize responde com tools')
    ok((await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, tools, 'v1')) === null, 'mcp: notificação não tem resposta')
    ok(((await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, tools, 'v1')) as any).result.tools.length === TOOLS.length, 'mcp: lista as ferramentas')
    ok(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'x' }, tools, 'v1')) as any).error.code === -32601, 'mcp: método desconhecido dá erro')
    const search = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1')) as any).result.content[0].text)
    ok(search.items.some((i) => i.id === 'roblox-studio') && search.items.every((i) => 'security' in i), 'mcp: busca acha Roblox com o selo de segurança')
    const plan: any = await tools.install_plan({ ids: ['pack:jogos-roblox', 'nao-existe'] })
    ok(plan.items.length >= 3 && plan.unknown.some((u: any) => u.target === 'nao-existe') && plan.system === 'win', 'mcp: plano expande o pack e avisa id desconhecido')
    const app: any = await tools.open_in_app({ ids: ['emil'] })
    ok(app.sent && requests[0]?.join() === 'emil', 'mcp: manda o pedido para o gerenciador (o agente local)')
    const noAgent: any = await createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), request: async () => false }).open_in_app({ ids: ['emil'] })
    ok(!noAgent.sent && noAgent.message.includes('npx specialist-agent open emil'), 'mcp: sem o gerenciador, explica como instalar')
    ok(((await tools.get_item({ id: 'ollama' })) as any).runsOnThisPC.verdict, 'mcp: detalhe diz se roda no PC')
    const x64: any = await tools.get_item({ id: 'x64dbg-mcp' })
    ok(x64.advancedUse === true && x64.advancedWarning.risk && x64.advancedWarning.network.includes('127.0.0.1'), 'mcp: uso avançado com o aviso de risco e de rede')
    ok(((await tools.get_item({ id: 'ollama' })) as any).advancedWarning === null, 'mcp: item comum sem aviso de uso avançado')
    const reversePlan: any = await tools.install_plan({ ids: ['pack:reversa-ctf'] })
    ok(reversePlan.advancedUse.packs.some((p: any) => p.id === 'reversa-ctf') && reversePlan.advancedUse.items.some((i: any) => i.id === 'remnux-mcp'), 'mcp: plano traz os avisos de uso avançado')
    ok(plan.advancedUse === null, 'mcp: plano comum sem aviso de uso avançado')
    const packs: any = await tools.list_packs({})
    const games = packs.packs.find((p: any) => p.id === 'games-agentes')
    ok(games.advancedUse === true && games.advancedWarning === null && games.advancedItems.includes('universal-modder'), 'mcp: pack comum com item de uso avançado aparece marcado')
    const ghidra: any = await tools.get_item({ id: 'ghidra' })
    ok(ghidra.advancedUse === true && ghidra.advancedWarning === null && ghidra.advancedPacks.some((p: any) => p.id === 'reversa-pc'), 'mcp: item só de packs marcados traz o aviso dos packs')
    ok(expandIds(['combo:canal'], indexCatalog(catalog)).ids.length > 1, 'mcp: combo: também vira itens')
    eq(expandIds([encodeSetup(['kokoro', 'ollama'])], indexCatalog(catalog)).ids, ['kokoro', 'ollama'], 'mcp: código SA- vira os itens')
    eq(expandIds([encodeSetup(['kokoro', 'sumiu'])], indexCatalog(catalog)).unknown.map((u) => u.target), ['sumiu'], 'mcp: item do código fora do catálogo volta em unknown')
    eq(expandIds('ollama', indexCatalog(catalog)).ids, ['ollama'], 'mcp: um id só, como texto, não vira letras')
    const reverseText: any = await tools.install_plan({ ids: 'pack:reversa-ctf' })
    ok(reverseText.advancedUse?.packs.some((p: any) => p.id === 'reversa-ctf'), 'mcp: pack pedido como texto também leva o aviso')
    for (const bad of [null, 42, [], 'x']) ok(((await handleMessage(bad as any, tools, 'v1')) as any)?.error?.code === -32600, `mcp: mensagem ${JSON.stringify(bad)} recebe erro, sem derrubar o conector`)
  })

  it('MCP connector: get_item lists a connector author tools, in the connector language, with the estimate (connector-tools R5)', async () => {
    const catalog = structuredClone(loadCliCatalog().catalog)
    const item = catalog.items.find((m) => m.id === 'playwright-mcp')!
    Object.assign(item, { tools: [{ name: 'browser_click', desc: 'Clica num elemento', descEn: 'Clicks an element' }, { name: 'browser_close', desc: 'Fecha a página' }], toolsCheckedAt: '2026-12-01', toolsSource: 'author', toolsTok: 21 })
    const base = { catalog, os: 'win' as const, detect: () => ({ os: 'win' as const, brand: '', vram: null, ram: null }) }
    const en: any = await createTools({ ...base, lang: 'en' }).get_item({ id: 'playwright-mcp' })
    eq(en.tools.list, [{ name: 'browser_click', description: 'Clicks an element' }, { name: 'browser_close', description: 'Fecha a página' }], 'English descriptions, the Portuguese one when there is no English one')
    eq([en.tools.source, en.tools.checkedAt, en.tools.estimatedTokens], ['author', '2026-12-01', 21], 'the source, the day it was checked and the build estimate')
    expect(en.tools.estimateNote).toMatch(/input schemas are left out/)
    const pt: any = await createTools({ ...base, lang: 'pt' }).get_item({ id: 'playwright-mcp' })
    eq(pt.tools.list[0].description, 'Clica num elemento', 'Portuguese descriptions in Portuguese')
    delete item.toolsTok
    const older: any = await createTools({ ...base, lang: 'en' }).get_item({ id: 'playwright-mcp' })
    ok(older.tools.estimatedTokens > 0, 'a catalog built before the estimate gets it from the same helper')
    const plain: any = await createTools({ ...base, lang: 'en' }).get_item({ id: 'ollama' })
    eq(plain.tools, null, 'an item without a list has no tools')
  })

  it('MCP connector: get_item explains the item in plain words, in the connector language (item-guide R16 to R18)', async () => {
    const catalog = structuredClone(loadCliCatalog().catalog)
    const base = { catalog, os: 'win' as const, detect: () => ({ os: 'win' as const, brand: '', vram: null, ram: null }), has: () => false, hasPrereq: () => false }
    const en = createTools({ ...base, lang: 'en' })
    const pt = createTools({ ...base, lang: 'pt' })
    const pw: any = await en.get_item({ id: 'playwright-mcp' })
    expect(pw.guide.whatItIs).toMatch(/^A connector/)
    expect(pw.guide.onThisComputer.changes[0]).toEqual({ text: expect.stringMatching(/playwright connector in Claude Code/), detail: expect.stringMatching(/^cmd \/c npx @playwright\/mcp/) })
    expect(((await pt.get_item({ id: 'playwright-mcp' })) as any).guide.whatItIs).toMatch(/^Um conector/)
    // An item without an analysis says so, in compact mode too: null would be dropped there.
    const item = catalog.items.find((m) => m.id === 'playwright-mcp')!
    delete (item as { security?: unknown }).security
    const none: any = prune(await en.get_item({ id: 'playwright-mcp' }))
    expect(none.guide.analysis).toMatchObject({ analyzed: false, summary: expect.stringMatching(/has not gone through/) })
    expect(none.guide.neverChecked).toBeUndefined()
    Object.assign(item, { security: { level: 'ok', checkedAt: '2026-12-01', checks: [{ id: 'comandos', ok: true }, { id: 'conteudo', ok: null }], findings: [] } })
    const unread: any = prune(await en.get_item({ id: 'playwright-mcp' }))
    expect(unread.guide.analysis.summary).toMatch(/The code was not read/)
    expect(unread.guide.neverChecked).toHaveLength(4)
    expect(unread.securityCheck).toBeUndefined()
    const withDeps = catalog.items.find((m) => m.deps.length)!
    expect(((await en.get_item({ id: withDeps.id })) as any).guide.comesWith).toEqual(expect.arrayContaining(withDeps.deps))
  }, 30000)

  it('MCP connector: install_plan carries the guide of each item, and an English answer has no Portuguese step (item-guide R17)', async () => {
    const { catalog } = loadCliCatalog()
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), has: () => false, hasPrereq: () => false })
    const plan: any = await tools.install_plan({ ids: ['pack:jogos-roblox', 'kokoro', 'dyad'] })
    for (const it of plan.items) {
      if (it.status === 'skip') expect(it.guide.changes, it.id).toEqual([])
      else expect(it.guide.changes.length, it.id).toBeGreaterThan(0)
      expect(typeof it.guide.analysis.analyzed, it.id).toBe('boolean')
      expect(it.steps.join(' '), it.id).not.toMatch(/página|cria a pasta|Abri a|Baixe|registra/)
    }
    const kinds = new Set(plan.items.filter((it: any) => it.status !== 'skip').map((it: any) => catalog.items.find((m) => m.id === it.id)!.kind))
    expect(new Set(Object.keys(plan.howItWorks))).toEqual(kinds)
    expect(plan.neverChecked).toHaveLength(4)
  }, 30000)

  it('MCP connector: get_item and install_plan answer for the AI that called, and Claude Code while it is unknown (item-guide R16, R17)', async () => {
    const { catalog } = loadCliCatalog()
    const agent = catalog.items.find((m) => m.kind === 'agent')!.id
    const answers = async (ai: Ai | null) => {
      const tools = createTools({ catalog, os: 'linux', lang: 'en', ai: () => ai, detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), has: () => false, hasPrereq: () => false })
      return { item: (await tools.get_item!({ id: 'supabase-mcp' })) as any, plan: (await tools.install_plan!({ ids: ['supabase-mcp', 'emil', agent] })) as any, alone: (await tools.install_plan!({ ids: [agent] })) as any, rule: { plan: (await tools.install_plan!({ ids: ['emil', 'rule-clean-output'] })) as any, sent: await tools.open_in_app!({ ids: ['rule-clean-output'] }) } }
    }
    for (const ai of AIS.filter((x) => x !== 'claude')) {
      const { item, plan, alone, rule } = await answers(ai)
      expect(item.guide.onThisComputer.changes[0].text, ai).toContain(`in ${AI_NAME[ai]}.`)
      expect(plan.ai).toBe(ai)
      const [mcp, skill, crew] = ['supabase-mcp', 'emil', agent].map((id) => plan.items.find((it: any) => it.id === id))
      expect(mcp.steps, ai).toEqual([`registers the connector supabase in ${AI_NAME[ai]}: https://mcp.supabase.com/mcp`])
      expect(skill.steps[0], ai).toMatch(new RegExp(`-a ${SKILLS_AGENT[ai]} -g -y$`))
      expect(crew, ai).toMatchObject({ status: 'skip', steps: [], reason: expect.stringContaining('Claude Code only') })
      expect(plan.howToInstall, ai).toBe(`To install in ${AI_NAME[ai]}, ask the user to run in a terminal: npx specialist-agent install supabase-mcp emil --ai ${ai}`)
      expect(alone.howToInstall, ai).toMatch(/^Nothing to install in /)
      const line = `npx specialist-agent rules install rule-clean-output --ai ${ai}${ai === 'cursor' ? ' --project' : ''}`
      expect(rule.plan.howToInstall, ai).toMatch(new RegExp(`install emil --ai ${ai} A rule installs only from a terminal.*${line}$`))
      expect(rule.sent, ai).toMatchObject({ sent: false, message: expect.stringContaining(line) })
    }
    const unknown = await answers(null)
    expect(unknown.plan).toMatchObject({ ai: 'claude', howToInstall: expect.stringContaining(`install supabase-mcp emil ${agent}`) })
    expect(unknown.plan.items.every((it: any) => it.status === 'install')).toBe(true)
  }, 60000)

  it('MCP connector: the tools tell the AI to explain before asking, never promising safety (item-guide R18)', () => {
    for (const name of ['get_item', 'install_plan', 'open_in_app', 'recommend']) {
      const t = TOOLS.find((x) => x.name === name)!
      for (const text of [t.description, t.short]) {
        expect(text, name).toMatch(/explain|guide|ask the user/i)
        expect(text, name).not.toMatch(/\b(safe|secure|guarantee|seguro)\b/i)
      }
    }
  })

  it('MCP connector: language, search total, checks of the computer and the reasons of open_in_app', async () => {
    const world = () => ({ locale: 'en-US', timeZone: 'UTC' })
    eq(langOf({ LC_ALL: 'pt_BR.UTF-8', LANG: 'en_US.UTF-8' }, world), 'pt', 'LC_ALL wins over LANG')
    eq(langOf({ LC_ALL: 'en_US.UTF-8', LANG: 'pt_BR.UTF-8' }, world), 'en', 'LC_ALL in English wins over LANG in Portuguese')
    eq(langOf({ LC_MESSAGES: 'pt_BR.UTF-8', LANG: 'en_US.UTF-8' }, world), 'pt', 'LC_MESSAGES wins over LANG')
    eq(langOf({ LANG: 'pt_BR.UTF-8' }, world), 'pt', 'LANG alone')
    eq(langOf({}, world), 'en', 'no variable and no Portuguese locale: English')
    eq(langOf({}, () => ({ locale: 'en-US', timeZone: 'America/Sao_Paulo' })), 'pt', 'a Brazil time zone: Portuguese')

    const { catalog } = loadCliCatalog()
    const base = { catalog, lang: 'en' as const, detect: () => ({ os: 'linux' as const, brand: '', vram: null, ram: null }) }
    const search: any = await createTools({ ...base, os: 'linux' }).search_catalog({ query: 'mcp', limit: 2 })
    ok(search.items.length === 2 && search.total > search.items.length, 'total counts every match, not the page')

    const withBrew: any = await createTools({ ...base, os: 'linux', has: (cmd) => cmd === 'brew', hasPrereq: () => true }).install_plan({ ids: ['yt-dlp', 'pack:jogos-roblox'] })
    eq(withBrew.items.find((i: any) => i.id === 'yt-dlp').status === 'manual', false, 'brew present on Linux: a brew step, not manual')
    ok(withBrew.prerequisites.length > 0 && withBrew.prerequisites.every((p: any) => p.found === true), 'the prerequisites found come out as found')
    const noBrew: any = await createTools({ ...base, os: 'linux', has: () => false, hasPrereq: () => false }).install_plan({ ids: ['yt-dlp'] })
    eq(noBrew.items[0].status, 'manual', 'without brew on Linux: manual')

    const send = async (answer: any) => (await createTools({ ...base, os: 'win', request: async () => answer }).open_in_app({ ids: ['emil'] })) as any
    const notStarted = await send('not-started')
    ok(!notStarted.sent && notStarted.reason === 'not-started' && /did not start/.test(notStarted.message) && !/not installed/.test(notStarted.message), 'installed agent that did not start')
    const refused = await send('refused')
    ok(!refused.sent && refused.reason === 'refused' && /refused/.test(refused.message), 'agent that refused the request')
    const sent = await send('sent')
    ok(sent.sent && sent.reason === 'sent', 'sent')
    const notInstalled = await send(false)
    ok(!notInstalled.sent && notInstalled.reason === 'not-installed' && /not installed/.test(notInstalled.message), 'false still means not installed')

    let called = 0
    const extra = Array.from({ length: MAX_REQUEST_IDS + 1 }, (_, i) => ({ ...catalog.items[0]!, id: `extra-${i}`, deps: [] }))
    const big = { ...catalog, items: [...catalog.items, ...extra] }
    const tooMany: any = await createTools({ ...base, catalog: big, os: 'win', request: async () => (called++, true) }).open_in_app({ ids: extra.map((m) => m.id) })
    ok(/at most 200/.test(tooMany.error) && called === 0, 'more than 200 ids: an error, without calling the manager')
  })

  it('MCP connector: askManager picks the reason from the running agent, the loader and the start', async () => {
    // A fake agent: whether it runs, whether the loader exists, whether it comes up after the start and whether it accepts.
    const agentWith = (o: { running: boolean; installed: boolean; comesUp: boolean; accepts: boolean }) => {
      const calls: string[] = []
      const paths = { state: 'estado.json', launcher: 'carregador.mjs', home: 'home' } as unknown as ReturnType<AgentProbes['paths']>
      const agent: AgentProbes = {
        paths: (os) => (calls.push(`paths:${os}`), paths),
        running: async (f) => (calls.push(`running:${f}`), o.running ? {} : null),
        ask: async (c, ids) => (calls.push(`ask:${ids.join(',')}`), o.accepts),
        installed: (f) => (calls.push(`installed:${f}`), o.installed),
        start: () => void calls.push('start'),
        wait: async (f) => (calls.push(`wait:${f}`), o.comesUp ? {} : null),
      }
      return { agent, calls }
    }
    const ask = async (o: Parameters<typeof agentWith>[0]) => {
      const { agent, calls } = agentWith(o)
      return { reason: await askManager(['emil'], 'win', agent), calls }
    }

    const running = await ask({ running: true, installed: true, comesUp: true, accepts: true })
    eq(running, { reason: 'sent', calls: ['paths:win', 'running:estado.json', 'ask:emil'] }, 'a running agent gets the request, nothing starts')
    const refused = await ask({ running: true, installed: true, comesUp: true, accepts: false })
    eq(refused, { reason: 'refused', calls: ['paths:win', 'running:estado.json', 'ask:emil'] }, 'a running agent that refuses: refused, and it is not started again')
    const none = await ask({ running: false, installed: false, comesUp: true, accepts: true })
    eq(none, { reason: 'not-installed', calls: ['paths:win', 'running:estado.json', 'installed:carregador.mjs'] }, 'no state and no loader: not-installed, nothing starts')
    const stuck = await ask({ running: false, installed: true, comesUp: false, accepts: true })
    eq(stuck, { reason: 'not-started', calls: ['paths:win', 'running:estado.json', 'installed:carregador.mjs', 'start', 'wait:estado.json'] }, 'started but it did not come up: not-started')
    const started = await ask({ running: false, installed: true, comesUp: true, accepts: true })
    eq(started.reason, 'sent', 'a stopped agent starts and gets the request')
    eq(started.calls.slice(-3), ['start', 'wait:estado.json', 'ask:emil'], 'the request goes after the agent comes up')
    const startedRefused = await ask({ running: false, installed: true, comesUp: true, accepts: false })
    eq(startedRefused.reason, 'refused', 'a started agent that refuses: refused')
  })
})
