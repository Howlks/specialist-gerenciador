// Core rules against the real catalog: the same ones the site, the app and the terminal use.
import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { advancedItems, advancedText, catalogUrl, completePacks, downloadCatalog, indexCatalog, isAdvanced, matchesSearch, MAX_CATALOG_BYTES, normalizeCatalog, packHasAdvanced, resolveChoice, validateCatalog } from '../src/catalog.ts'
import { decodeCode, encodeSetup, isSetupCode } from '../src/codes.ts'
import { applyOverrides, parseGPU, parseOS, parseWinRegistryVram, pcKnown, torchFor, verdict, verdictCode, WIN_4GB_NOTE } from '../src/hardware.ts'
import { loadCatalog } from '../src/node/catalog.ts'
import { detectHardware } from '../src/node/hardware.ts'
import { buildPlan as buildPlanReal, cmdQuotes, isManual, itemSteps as itemStepsReal, marketplaceState, runText, winMcp } from '../src/plan.ts'
import { neededPrereqs, prereqSteps as prereqStepsReal } from '../src/prereqs.ts'
import { resolveDeps, resolveTargets, suggest } from '../src/resolve.ts'
import type { Catalog, Step } from '../src/types.ts'
import { tempFolder } from './temp-folder.ts'
import { validateCatalog as validateBuild } from '../../../scripts/validate.mjs'

const CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json')
const TMP = tempFolder('sa-core-test-')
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

const { catalog: cat } = loadCatalog({ path: CATALOG_PATH, cachePath: null })
const index = indexCatalog(cat)
const byId: Record<string, any> = index.byId
const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'
const ctx = (os: 'win' | 'mac' | 'linux', extra: Record<string, unknown> = {}) => ({ os, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), has: () => false, join, ...extra })
// In the tests, the steps are read field by field without narrowing the type of each one.
const itemSteps = (...a: Parameters<typeof itemStepsReal>) => itemStepsReal(...a) as { status: string; reason?: string; steps: any[] }
const buildPlan = (...a: Parameters<typeof buildPlanReal>) => buildPlanReal(...a) as any
const prereqSteps = (...a: Parameters<typeof prereqStepsReal>) => prereqStepsReal(...a) as any[]
const cmds = (steps: Step[]) => steps.flatMap((s) => (s.type === 'shell' ? [s.cmd] : []))

// Small made-up catalog, for cases the real catalog does not have.
function fakeCatalog(items: Record<string, unknown>[], packs: unknown[] = []): Catalog {
  const base = { version: 1, starThreshold: 500, categories: { codigo: 'Código' }, kinds: { plugin: 'Plugin', app: 'Programa' }, environments: { ccpc: { name: 'Claude Code no PC', short: 'Code no PC' }, app: { name: 'Programa no PC', short: 'Programa' } }, prerequisites: { claude: 'Claude Code', git: 'Git' } }
  const full = { ...base, items: items.map((m) => ({ name: String(m.id).toUpperCase(), repo: 'dono/' + m.id, kind: 'plugin', env: ['ccpc'], cats: ['code'], gh: { stars: 1000 }, i: { t: 'info', msg: 'oi' }, ...m })), packs }
  return normalizeCatalog(full as unknown as Catalog)
}

describe('core', () => {
  it('catalog', async () => {
    ok(existsSync(CATALOG_PATH), 'existe catalog/catalog.json')
    eq(validateCatalog(JSON.parse(readFileSync(CATALOG_PATH, 'utf8'))), [], 'o catálogo real passa na validação')
    ok(cat.items.length > 50 && cat.packs.length > 10, 'o catálogo tem itens e combos')
    for (const id of ['framepack', 'ltx-desktop', 'upscayl', 'ollama', 'whisper', 'buzz', 'comfyui', 'comfyui-mcp', 'claude-motion', 'remotion-skills', 'rtvc', 'kokoro', 'threejs-game', 'terminal-browser', 'claude-squad', 'yt-dlp', 'roblox', 'voice-pro', 'yt-auto-dub', 'dyad']) {
      ok(!!byId[id], `o item ${id} existe`)
    }
    eq(resolveChoice('Programa', cat.kinds, 'type'), 'app', '--type aceita o nome "Programa"')
    eq(resolveChoice('conector mcp', cat.kinds, 'type'), 'mcp', '--type aceita "conector mcp"')
    eq(resolveChoice('vídeo', cat.categories, 'category'), 'video', '--category aceita acento')
    eq(resolveChoice('navegador', cat.environments, 'where'), 'chat', '--where aceita "navegador"')
    // Names only the aliases know, under the keys the terminal passes (the --type and --where flag names).
    eq(resolveChoice('connector', cat.kinds, 'type'), 'mcp', '--type takes the alias "connector"')
    eq(resolveChoice('browser', cat.environments, 'where'), 'chat', '--where takes the alias "browser"')
    eq(resolveChoice('xyz', cat.kinds, 'type'), null, 'valor desconhecido devolve null')
    ok(matchesSearch(byId.kokoro, ['voz'], cat), 'a busca "voz" acha o Kokoro')
    ok(!matchesSearch(byId.ollama, ['voz', 'piano'], cat), 'a busca exige todas as palavras')
    ok(matchesSearch(byId.ollama, ['olama'], cat) && matchesSearch(byId.blender, ['blendr'], cat), 'a busca do terminal aceita erro de digitação')
  ok(!matchesSearch(byId['spec-kit'], ['voice'], cat) && !matchesSearch(byId.opencode, ['voice'], cat), 'voice não acha quem só tem "você"')
  ok(matchesSearch(byId.blender, ['bledner'], cat) && matchesSearch(byId.superpowers, ['superpowres'], cat), 'letras trocadas continuam achando')
    ok(!matchesSearch(byId.ollama, ['zzqxj'], cat), 'palavra sem parecido não acha')
  })

  it('advanced use', () => {
    const reverse = ['remnux-mcp', 'ctf-skills', 'apktool', 'frida', 'objection', 'android-re', 'reverse-api', 'mitmproxy2swagger', 'universal-modder', 'x64dbg-mcp']
    eq(cat.items.filter((m) => isAdvanced(m)).map((m) => m.id).sort(), [...reverse].sort(), 'os itens de uso avançado do catálogo')
    eq(cat.packs.filter((p) => isAdvanced(p)).map((p) => p.theme), ['reverse', 'reverse', 'reverse', 'reverse', 'reverse'], 'os 5 packs do tema reverse')
    ok(advancedText(byId['x64dbg-mcp'], 'network').includes('127.0.0.1') && advancedText(byId['x64dbg-mcp'], 'network', 'en').includes('127.0.0.1'), 'x64dbg-mcp avisa da rede nos dois idiomas')
    ok(advancedText(byId.frida, 'risk', 'en') !== advancedText(byId.frida, 'risk'), 'aviso em inglês')
    eq(advancedText(byId.ollama, 'risk'), '', 'item comum sem aviso')
    eq(advancedItems(['ollama', 'frida', 'nao-existe'], byId).map((m) => m.id), ['frida'], 'só os de uso avançado, na ordem')
    ok(packHasAdvanced(index.packById['games-agentes']!, byId) && !isAdvanced(index.packById['games-agentes']), 'pack comum com item de uso avançado pede o aviso')
    ok(!packHasAdvanced(index.packById['canal']!, byId), 'pack comum sem aviso')
  })

  it('setup codes', async () => {
    const code = encodeSetup(['ollama', 'open-webui'])
    ok(code.startsWith('SA-'), 'o código começa com SA-')
    eq(decodeCode(code), ['ollama', 'open-webui'], 'SA- volta para os mesmos ids')
    const payload = code.slice(3)
    eq(decodeCode('PLUG-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo antigo PLUG-')
    eq(decodeCode('PAC-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo antigo PAC-')
    eq(decodeCode('sa-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo em minúsculas')
    const siteCode = 'PLUG-' + btoa('kokoro,buzz').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    eq(decodeCode(siteCode), ['kokoro', 'buzz'], 'lê códigos gerados pelo site antigo')
    eq(decodeCode(encodeSetup(cat.packs[0].mods)), cat.packs[0].mods, 'ida e volta com um combo inteiro')
    eq(decodeCode('SA-%%%'), [], 'código inválido devolve lista vazia')
    eq(decodeCode('SA-' + Buffer.from('ok,<script>').toString('base64url')), [], 'código com id estranho é recusado')
    ok(isSetupCode(code) && !isSetupCode('ollama'), 'reconhece o que é código')
  })

  it('dependencies', async () => {
    let r = resolveDeps(['claude-motion'], byId)
    eq(r.ids, ['remotion-skills', 'claude-motion'], 'a dependência vem antes de quem precisa dela')
    eq(r.why, { 'remotion-skills': 'claude-motion' }, 'diz quem puxou a dependência')
    r = resolveDeps(['comfyui-mcp', 'comfyui'], byId)
    eq(r.ids, ['comfyui', 'comfyui-mcp'], 'reordena quando a dependência também foi escolhida')
    eq(r.why, {}, 'dependência escolhida pela pessoa não aparece como "vem junto"')
    const chain = indexCatalog(fakeCatalog([{ id: 'a', deps: ['b'] }, { id: 'b', deps: ['c'] }, { id: 'c' }]))
    eq(resolveDeps(['a'], chain.byId).ids, ['c', 'b', 'a'], 'dependências em cadeia')
    const loop = indexCatalog(fakeCatalog([{ id: 'x', deps: ['y'] }, { id: 'y', deps: ['x'] }]))
    eq(resolveDeps(['x'], loop.byId).ids, ['y', 'x'], 'dependência circular não trava')
  })

  it('targets and combos', async () => {
    let r: any
    const method = index.packById.metodo
    eq(resolveTargets(['combo:metodo'], index).ids, method.mods, 'combo:<id> vira a lista do combo')
    eq(resolveTargets(['metodo'], index).ids, method.mods, 'o id do combo sozinho também funciona')
    eq(resolveTargets(['COMBO:metodo'], index).ids, method.mods, 'não diferencia maiúsculas')
    eq(resolveTargets([encodeSetup(['ollama', 'buzz'])], index).ids, ['ollama', 'buzz'], 'código SA- como alvo')
    eq(resolveTargets(['ollama', 'combo:ia-local'], index).ids, index.packById['ia-local'].mods, 'não repete itens')
    r = resolveTargets(['olama'], index)
    ok(r.ids.length === 0 && r.unknown.length === 1, 'id errado vira desconhecido')
    ok(suggest('olama', cat).includes('ollama'), 'sugere "ollama" para "olama"')
    r = resolveTargets([encodeSetup(['ollama', 'nao-existe'])], index)
    ok(same(r.ids, ['ollama']) && r.unknown[0].fromCode, 'código com item que não existe é avisado')
    r = resolveDeps(resolveTargets(['combo:canal'], index).ids, byId)
    eq(r.ids, ['kokoro', 'remotion-skills', 'claude-motion', 'comfyui', 'comfyui-mcp'], 'combo canal com dependências na ordem')
  })

  it('plan per operating system', async () => {
    let st = itemSteps(byId.ollama, ctx('win'))
    eq([st.steps[0].type, st.steps[0].file, st.steps[0].args], ['exec', 'powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', byId.ollama.i.win]], 'Windows: t:"one" roda pelo PowerShell')
    st = itemSteps(byId.ollama, ctx('mac'))
    eq([st.steps[0].file, st.steps[0].args], ['bash', ['-c', byId.ollama.i.mac]], 'Mac: t:"one" roda pelo bash')
    st = itemSteps(byId.ollama, ctx('linux'))
    eq(st.steps[0].file, 'bash', 'Linux: t:"one" roda pelo bash')
    eq(itemSteps(byId['terminal-browser'], ctx('win')).status, 'skip', 'Windows: pula item sem versão para Windows')
    eq(itemSteps(byId['claude-squad'], ctx('win')).status, 'skip', 'Windows: pula item com os.win = 0')
    eq(itemSteps(byId.framepack, ctx('mac')).status, 'skip', 'Mac: pula o FramePack')
    st = itemSteps(byId['threejs-game'], ctx('win'))
    ok(cmds(st.steps)[0].includes('--skill "*"'), 'Windows: aspas simples viram aspas duplas no cmd')
    st = itemSteps(byId['threejs-game'], ctx('mac'))
    ok(cmds(st.steps)[0].includes("--skill '*'"), 'Mac: o comando fica igual ao do catálogo')
    eq(cmdQuotes("a 'b c' \"d\""), 'a "b c" "d"', 'troca só as aspas simples')
    eq(winMcp('claude mcp add --scope user playwright -- npx @playwright/mcp@latest'), 'claude mcp add --scope user playwright -- cmd /c npx @playwright/mcp@latest', 'Windows: conector com npx ganha cmd /c')
    eq(winMcp('claude mcp add --scope user blender -- uvx mcp-for-blender'), 'claude mcp add --scope user blender -- uvx mcp-for-blender', 'Windows: conector sem npx fica igual')
    st = itemSteps(byId.kokoro, ctx('win'))
    eq(st.steps.map((s) => s.type), ['mkdir', 'exec', 'shell'], 'pip: cria a pasta, cria o ambiente e instala')
    eq(st.steps[0].path, join(BASE, 'kokoro'), 'pip: pasta dentro de ~/SpecialistAgent')
    eq(st.steps[2].cmd, 'uv pip install --torch-backend=auto "kokoro>=0.9.4" soundfile', 'pip: pacotes com aspas duplas')
    // Without the analyzed commit, whatever the daily scan wrote in the catalog (the pinned plan is in pinning.test.ts).
    st = itemSteps({ ...byId['yt-auto-dub'], security: { ...byId['yt-auto-dub'].security, commit: undefined } }, ctx('linux'))
    eq(st.steps.map((s) => (s.type === 'exec' ? s.file + ' ' + s.args.slice(0, 2).join(' ') : s.type)), ['git clone --depth', 'uv venv --python', 'uv pip install'], 'repo com venv e pipLocal')
    eq(st.steps[0].unlessExists, join(BASE, 'youtube-auto-dub'), 'repo: só clona se a pasta não existir')
    st = itemSteps(byId.roblox, ctx('linux'))
    eq(st.steps[0].args.at(-1), join(H, '.claude', 'skills', 'roblox-game'), 'skilldir vai para ~/.claude/skills')
    st = itemSteps(byId.dyad, ctx('win'))
    eq([st.status, st.steps[0].type, st.steps[0].url], ['manual', 'open', byId.dyad.i.win], 'open: abre a página e conta como passo manual')
    eq(itemSteps(byId['voice-pro'], ctx('win')).steps.at(-1).text, byId['voice-pro'].i.msgWin, 'repo só com mensagem usa msgWin no Windows')
    eq(itemSteps(byId['voice-pro'], ctx('mac')).steps.at(-1).text, byId['voice-pro'].i.msgMac, 'e msgMac no Mac')
    ok(isManual(byId['voice-pro'].i) && !isManual(byId['claude-motion'].i) && isManual(byId['you-should-know'].i), 'regra de passo manual igual à do site')
    eq(itemSteps(byId['yt-dlp'], ctx('linux')).status, 'manual', 'Linux sem Homebrew: comando "brew" vira passo manual')
    eq(itemSteps(byId['yt-dlp'], ctx('linux', { has: (x) => x === 'brew' })).steps[0].file, 'bash', 'Linux com Homebrew: roda o comando')

    // Marketplace repeated across items: runs only once and error is tolerated.
    const mk = fakeCatalog([
      { id: 'um', i: { t: 'cmd', c: ['claude plugin marketplace add dono/kit', 'claude plugin install um@kit'] } },
      { id: 'dois', i: { t: 'cmd', c: ['claude plugin marketplace add dono/kit', 'claude plugin install dois@kit'] } },
      { id: 'tres', i: { t: 'repo', url: 'https://github.com/dono/tres', dir: 'tres', all: ['claude plugin marketplace add dono/kit', 'claude plugin install tres@kit'] } },
    ])
    const mkIndex = indexCatalog(mk)
    let plan = buildPlan(['um', 'dois', 'tres'], mk, mkIndex, { os: 'linux', base: BASE, home: H })
    const all = plan.items.flatMap((it) => it.steps).filter((s) => s.type === 'shell')
    eq(all.filter((s) => s.cmd === 'claude plugin marketplace add dono/kit').length, 1, 'marketplace add repetido aparece uma vez só')
    ok(all.find((s) => s.cmd.startsWith('claude plugin marketplace add')).lenient, 'marketplace add tolera erro')
    ok(all.filter((s) => s.cmd.startsWith('claude plugin install')).every((s) => !s.lenient), 'plugin install não tolera erro')
    eq(cmds(plan.items[1].steps), ['claude plugin install dois@kit'], 'o segundo item fica só com o install')
    const seen = new Set<string>()
    eq([marketplaceState('claude plugin marketplace add a/b', seen), marketplaceState('claude plugin marketplace add a/b', seen), marketplaceState('npm i', seen)], [1, 2, 0], 'estados do marketplace add')

    // {TORCH}
    const rtvcCmd = (os, pc) => cmds(itemSteps(byId.rtvc, ctx(os, { torch: torchFor(os, pc) })).steps)[0]
    eq(rtvcCmd('win', { brand: 'nvidia' }), 'uv sync --extra cuda', '{TORCH} = cuda com NVIDIA no Windows')
    eq(rtvcCmd('linux', { brand: 'nvidia' }), 'uv sync --extra cuda', '{TORCH} = cuda com NVIDIA no Linux')
    eq(rtvcCmd('win', { brand: 'amd' }), 'uv sync --extra cpu', '{TORCH} = cpu com AMD')
    eq(rtvcCmd('mac', { brand: 'apple' }), 'uv sync --extra cpu', '{TORCH} = cpu no Mac')
    eq(rtvcCmd('win', null), 'uv sync --extra cpu', '{TORCH} = cpu sem saber a placa')
    eq(runText(byId.rtvc, 'cuda'), 'Na pasta: uv run --extra cuda demo_toolbox.py', '{TORCH} também no texto de uso')
    plan = buildPlan(['rtvc'], cat, index, { os: 'win', base: BASE, home: H, pc: { os: 'win', brand: 'nvidia', vram: 8, ram: 16 } })
    eq(plan.torch, 'cuda', 'o plano escolhe cuda com NVIDIA')

    // Full plan and prerequisites
    plan = buildPlan(resolveTargets(['combo:canal'], index).ids, cat, index, { os: 'win', base: BASE, home: H, hasPrereq: () => false, has: (x) => x === 'winget' })
    eq(plan.items.map((it) => it.m.id), ['kokoro', 'remotion-skills', 'claude-motion', 'comfyui', 'comfyui-mcp'], 'plano do combo canal na ordem')
    eq(plan.items.find((it) => it.m.id === 'comfyui').why.id, 'comfyui-mcp', 'o plano diz por que o ComfyUI entrou')
    eq(plan.prereqs.map((p) => p.id), ['git', 'uv', 'node', 'ffmpeg', 'espeak', 'claude'], 'pré-requisitos na ordem do site')
    const preWin = plan.prereqSteps
    ok(preWin.some((s) => s.file === 'winget' && s.args.includes('Git.Git')), 'Windows: Git pelo winget')
    ok(preWin.some((s) => s.file === 'winget' && s.args.includes('astral-sh.uv') && s.args.includes('--accept-package-agreements')), 'Windows with winget: uv through winget')
    ok(!preWin.some((s) => s.file === 'powershell' && /astral\.sh/.test(s.args.at(-1))), 'Windows with winget: not the uv script')
    eq(prereqSteps(['uv'], 'win', { has: () => false }).map((s: any) => s.args?.at(-1)), ['irm https://astral.sh/uv/install.ps1 | iex'], 'Windows without winget: uv through the official installer')
    ok(preWin.some((s) => s.file === 'powershell' && s.args.at(-1) === 'irm https://claude.ai/install.ps1 | iex'), 'Windows: Claude Code pelo instalador oficial')
    ok(preWin.some((s) => s.type === 'open' && s.url.includes('espeak-ng')), 'Windows: eSpeak NG abre a página')
    ok(plan.installsClaude, 'avisa que o Claude Code será instalado')
    const noWinget = prereqSteps(['git'], 'win', { has: () => false })
    ok(noWinget[0].type === 'msg' && noWinget[0].text.includes('winget'), 'Windows sem winget: explica o que fazer')
    const preMac = prereqSteps(['git', 'claude'], 'mac', { has: () => false })
    eq(preMac.map((s) => s.cmd), ['/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"', 'brew install git', 'curl -fsSL https://claude.ai/install.sh | bash'], 'Mac: instala o Homebrew antes')
    eq(prereqSteps(['git'], 'mac', { has: () => true }).map((s) => s.cmd), ['brew install git'], 'Mac com Homebrew: não reinstala')
    eq(prereqSteps(['ffmpeg', 'uv'], 'linux', { has: (x) => x === 'apt-get' || x === 'sudo' }).map((s) => s.cmd), ['sudo apt-get update && sudo apt-get install -y ffmpeg', 'curl -LsSf https://astral.sh/uv/install.sh | sh'], 'Linux: apt com sudo e uv oficial')
    eq(prereqSteps(['git'], 'linux', { has: (x) => x === 'apt-get', isRoot: true })[0].cmd, 'apt-get update && apt-get install -y git', 'Linux como root: sem sudo')
    eq(neededPrereqs([byId['terminal-browser'], byId.kokoro], 'win'), ['uv', 'espeak'], 'item pulado no sistema não pede pré-requisito')
    plan = buildPlan(['claude-squad'], cat, index, { os: 'mac', base: BASE, home: H, hasPrereq: () => true, has: () => false })
    ok(plan.prereqSteps.some((s) => s.label === 'Homebrew'), 'Mac: comando com brew pede o Homebrew')
  })

  it('verdicts (same rule as the site)', async () => {
    const profiles: Record<string, any> = {
      rtx: { os: 'win', brand: 'nvidia', vram: 8, ram: 16 },
      mac: { os: 'mac', brand: 'apple', vram: null, ram: 16 },
      intel: { os: 'win', brand: 'intel', vram: 0, ram: 8 },
    }
    const expected = {
      framepack: { rtx: 'ok', mac: 'no', intel: 'no' },
      'ltx-desktop': { rtx: 'no', mac: 'no', intel: 'no' },
      upscayl: { rtx: 'ok', mac: 'ok', intel: 'slow' },
      ollama: { rtx: 'ok', mac: 'ok', intel: 'slow' },
      whisper: { rtx: 'ok', mac: 'slow', intel: 'slow' },
      buzz: { rtx: 'ok', mac: 'ok', intel: 'ok' },
    }
    for (const [id, exp] of Object.entries(expected)) {
      for (const [p, k] of Object.entries(exp)) eq(verdict(byId[id], profiles[p], byId).k, k, `${id} no perfil ${p}`)
    }
    eq(verdict(byId.framepack, profiles.mac, byId).t, 'Sem versão para Mac', 'FramePack no Mac: sem versão')
    eq(verdict(byId.framepack, profiles.intel, byId).d, 'Precisa de placa NVIDIA.', 'FramePack sem NVIDIA: explica o motivo')
    ok(verdict(byId['ltx-desktop'], profiles.mac, byId).d.includes('no Mac, a memória é dividida'), 'LTX no Mac: fala da memória dividida')
    eq(verdict(byId.buzz, profiles.intel, byId).t, 'Roda bem até sem placa', 'Buzz leve roda no processador')
    eq(verdict(byId.comfyui, profiles.rtx, byId).k, 'slow', 'ComfyUI com 8 GB fica no limite')
    const fromV = verdict(byId['comfyui-mcp'], profiles.rtx, byId)
    ok(fromV.k === 'slow' && fromV.d.startsWith('Depende do ComfyUI'), 'req.from herda o veredito do ComfyUI')
    eq(verdict(byId.ollama, { os: 'win', brand: '', vram: null, ram: 16 }, byId).k, 'none', 'sem saber a placa: "configure seu PC"')
    eq(verdict(byId.ollama, { os: 'mac', brand: 'apple', vram: null, ram: null }, byId).t, 'Informe a memória do Mac', 'Mac sem RAM: pede a memória')
    eq(verdict(byId.superpowers, profiles.intel, byId).k, 'addon', 'plugin do Claude roda em qualquer PC')
    ok(!pcKnown({ brand: 'nvidia', vram: null }) && pcKnown({ brand: 'apple', vram: null }), 'pcKnown igual ao site')
    const noMin = verdict({ id: 'x', env: ['app'], req: { r: 4, gpu: 'any' } } as any, { os: 'win', brand: 'nvidia', vram: 0, ram: 16 }, byId)
    eq([noMin.k, noMin.d], ['no', 'Pede pelo menos 1 GB de placa.'], 'without req.v the minimum shown is 1 GB, never undefined')
    eq(verdict(byId.framepack, { os: 'win', brand: '', vram: null, ram: 16 }, byId).d, 'Ideal: placa com 8 GB NVIDIA e 16 GB de RAM.', 'unknown PC: the ideal card and RAM')
  })

  it('verdict codes: the reason each app turns into its own text, the phone and the inherited chain', () => {
    const find = (id: string) => byId[id]
    eq([verdictCode(byId.ollama, { os: 'mobile', brand: '', vram: null, ram: null }, find).k, verdictCode(byId.ollama, { os: 'mobile' }, find).code], ['none', 'mobile'], 'a phone does not run programs')
    eq(verdictCode(byId.superpowers, { os: 'mobile' }, find).code, 'addon', 'a Claude add-on works from a phone')
    eq(verdictCode(byId.framepack, { os: 'mac', brand: 'apple', vram: null, ram: 16 }, find), { k: 'no', code: 'os', params: { os: 'mac' }, from: [] }, 'no version for the system')
    eq(verdictCode(byId.framepack, { os: 'win', brand: 'nvidia', vram: 4, ram: 16 }, find).params, { v: 6 }, 'the minimum goes in the params')
    const inherited = verdictCode(byId['comfyui-mcp'], { os: 'win', brand: 'nvidia', vram: 8, ram: 16 }, find)
    eq([inherited.k, inherited.code, inherited.params, inherited.from.map((x) => x.id)], ['slow', 'lim', { r: 12 }, ['comfyui']], 'req.from: the reason of the base item, with the chain')
  })

  it('hardware detection', async () => {
    eq([parseGPU('NVIDIA GeForce RTX 3060').brand, parseGPU('NVIDIA GeForce RTX 3060').vram], ['nvidia', 12], 'RTX 3060 de mesa = 12 GB')
    eq(parseGPU('NVIDIA GeForce RTX 3050 Laptop GPU').vram, 4, 'RTX 3050 de notebook = 4 GB')
    eq(parseGPU('NVIDIA GeForce RTX 3060').note, 'Existe versão de 8 ou 12 GB. Confira.', 'the note of a model with two memory sizes keeps its text')
    eq(parseGPU('NVIDIA GeForce RTX 3060 Laptop GPU').note, '', 'a laptop model gets no note')
    eq([parseGPU('AMD Radeon RX 6600 XT').brand, parseGPU('AMD Radeon RX 6600 XT').vram], ['amd', 8], 'RX 6600 XT = 8 GB')
    eq([parseGPU('Intel(R) UHD Graphics 630').brand, parseGPU('Intel(R) UHD Graphics 630').vram], ['intel', 0], 'Intel integrada = 0 GB')
    eq(parseGPU('Apple M2 Pro').brand, 'apple', 'Apple M2')
    const fake = (outputs) => (file) => (outputs[file] != null ? { status: 0, stdout: outputs[file] } : { status: 1, stdout: '' })
    const noSys = { pciGPUs: () => [], amdVram: () => null }
    let pc = detectHardware({ os: 'linux', run: fake({ 'nvidia-smi': 'NVIDIA GeForce RTX 4070, 12282\n' }), mem: 32 * 2 ** 30, sys: noSys })
    eq([pc.brand, pc.vram, pc.ram, pc.source], ['nvidia', 12, 32, 'nvidia-smi'], 'Linux com nvidia-smi')
    const cim = JSON.stringify([{ Name: 'Intel(R) UHD Graphics 770', AdapterRAM: 1073741824 }, { Name: 'AMD Radeon RX 6600 XT', AdapterRAM: 4293918720 }])
    pc = detectHardware({ os: 'win', run: fake({ powershell: cim }), mem: 16 * 2 ** 30 })
    eq([pc.brand, pc.vram, pc.approx], ['amd', 8, true], 'Windows sem nvidia-smi: usa o PowerShell e escolhe a placa dedicada')
    pc = detectHardware({ os: 'win', run: fake({ powershell: JSON.stringify({ Name: 'Intel(R) Iris(R) Xe Graphics', AdapterRAM: 2147483648 }) }), mem: 8 * 2 ** 30 })
    eq([pc.brand, pc.vram, pc.ram], ['intel', 0, 8], 'Windows só com Intel integrada')
    // A card outside the table: AdapterRAM stops at 4 GB, the registry has the real size.
    const a4000 = JSON.stringify({ Name: 'NVIDIA RTX A4000', AdapterRAM: 4293918720 })
    const registry = JSON.stringify([{ DriverDesc: 'Intel(R) UHD Graphics 770', 'HardwareInformation.qwMemorySize': 0 }, { DriverDesc: 'NVIDIA RTX A4000', 'HardwareInformation.qwMemorySize': 17179869184 }])
    const powershell = (outputs: string[]) => {
      const calls: string[] = []
      const run = (file: string, args: string[]) => (file === 'powershell' ? (calls.push(args.at(-1)!), { status: 0, stdout: outputs[calls.length - 1] ?? '' }) : { status: 1, stdout: '' })
      return { run, calls }
    }
    let ps = powershell([a4000, registry])
    pc = detectHardware({ os: 'win', run: ps.run, mem: 16 * 2 ** 30 })
    eq([pc.brand, pc.vram, pc.approx, pc.note], ['nvidia', 16, true, ''], 'Windows: card outside the table takes its memory from the registry')
    ok(ps.calls.length === 2 && ps.calls[1]!.includes('HardwareInformation.qwMemorySize'), 'the registry is read only after the 4 GB cap')
    ps = powershell([a4000, ''])
    pc = detectHardware({ os: 'win', run: ps.run, mem: 16 * 2 ** 30 })
    eq([pc.vram, pc.note], [4, WIN_4GB_NOTE], 'without the registry value: 4 GB and the note')
    ps = powershell([cim])
    detectHardware({ os: 'win', run: ps.run, mem: 16 * 2 ** 30 })
    eq(ps.calls.length, 1, 'a card in the table does not read the registry')
    eq(parseWinRegistryVram(JSON.stringify({ DriverDesc: 'X', 'HardwareInformation.qwMemorySize': 25769803776 })), [{ name: 'X', vram: 24 }], 'one registry entry (not a list)')
    const lspci = '00:02.0 VGA compatible controller: Intel Corporation Alder Lake-P Integrated Graphics Controller\n01:00.0 3D controller: NVIDIA Corporation GA107M [GeForce RTX 3050 Mobile] (rev a1)\n'
    pc = detectHardware({ os: 'linux', run: fake({ lspci }), mem: 16 * 2 ** 30, sys: noSys })
    eq([pc.brand, pc.vram, pc.source], ['nvidia', 4, 'lspci'], 'Linux sem driver: lê o lspci')
    pc = detectHardware({ os: 'linux', run: fake({}), mem: 8 * 2 ** 30, sys: { pciGPUs: () => [{ name: '', brand: 'amd', vram: null, approx: true, note: '' }], amdVram: () => 16 } })
    eq([pc.brand, pc.vram], ['amd', 16], 'Linux sem lspci: lê o /sys')
    const macJson = JSON.stringify({ SPDisplaysDataType: [{ _name: 'Apple M2', sppci_model: 'Apple M2', spdisplays_vendor: 'sppci_vendor_Apple' }] })
    pc = detectHardware({ os: 'mac', run: fake({ system_profiler: macJson }), mem: 16 * 2 ** 30 })
    eq([pc.brand, pc.vram, pc.ram], ['apple', null, 16], 'Mac com chip Apple')
    const intelMac = JSON.stringify({ SPDisplaysDataType: [{ sppci_model: 'Intel UHD Graphics 630', spdisplays_vram: '1536 MB', spdisplays_vendor: 'Intel' }, { sppci_model: 'AMD Radeon Pro 5500M', spdisplays_vram: '4 GB', spdisplays_vendor: 'sppci_vendor_amd' }] })
    pc = detectHardware({ os: 'mac', run: fake({ system_profiler: intelMac }), mem: 16 * 2 ** 30 })
    eq([pc.brand, pc.vram], ['amd', 4], 'Mac Intel com placa AMD')
    pc = detectHardware({ os: 'mac', run: fake({}), mem: 8 * 2 ** 30, arch: 'arm64' })
    eq(pc.brand, 'apple', 'Mac arm64 sem system_profiler')
    pc = applyOverrides({ os: 'win', brand: '', vram: null, ram: 8, name: '', source: '', approx: false, note: '' }, { gpu: 'nvidia', vram: '8', ram: '16' })
    eq([pc.brand, pc.vram, pc.ram], ['nvidia', 8, 16], '--gpu, --vram e --ram mandam')
    eq(applyOverrides({ os: 'win', brand: 'nvidia', vram: 8, ram: 8 }, { gpu: 'none' }).vram, 0, '--gpu none zera a placa')
    eq(applyOverrides({ os: 'win', brand: 'nvidia', vram: 8, ram: 8 }, { gpu: 'amd' }).vram, null, 'trocar a marca sem --vram deixa a memória em aberto')
    throws(() => applyOverrides({} as any, { gpu: 'voodoo' }), '--gpu inválido dá erro', (e) => e.userInput)
    throws(() => applyOverrides({} as any, { vram: 'muito' }), '--vram inválido dá erro', (e) => e.userInput)
    eq(parseOS('Windows'), 'win', '--os aceita "Windows"')
  })

  // About 20 validations of a full copy of the real catalog and catalog files written and loaded: 1 s alone, over the
  // default 5 s under the full check.
  it('catalog validation and update', async () => {
    const good = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'))
    const broken = (fn) => {
      const copy = structuredClone(good)
      fn(copy)
      return validateCatalog(copy)
    }
    ok(broken((x) => { x.items[0].i = { t: 'repo', url: 'https://github.com/a/b', dir: '../fora' } }).length > 0, 'recusa pasta com ".."')
    ok(broken((x) => { x.items[0].i = { t: 'repo', url: 'http://github.com/a/b', dir: 'b' } }).length > 0, 'recusa repositório sem https')
    ok(broken((x) => { x.items[0].i = { t: 'rodar-tudo' } }).length > 0, 'recusa jeito de instalar desconhecido')
    ok(broken((x) => { x.site = 'http://exemplo.com' }).length > 0, 'recusa site sem https')
    ok(validateCatalog({ ...good, updatedAt: '2999-01-01' }, { checkFuture: true }).length > 0, 'recusa data no futuro quando pedido')
    ok(broken((x) => { x.updatedAt = 'ontem' }).length > 0, 'recusa data inválida')
    ok(broken((x) => { x.version = 99 }).length > 0, 'recusa catálogo de versão mais nova')
    ok(broken((x) => { x.items[0].deps = ['nao-existe'] }).length > 0, 'recusa dependência que não existe')
    ok(broken((x) => { x.packs[0].mods.push('nao-existe') }).length > 0, 'recusa combo com item que não existe')
    ok(broken((x) => { x.items[1].id = x.items[0].id }).length > 0, 'recusa id repetido')
    for (const id of ['sa-x', 'plug-y', 'pac-z']) ok(broken((x) => { x.items[0].id = id }).some((p) => p.includes('código de setup')), `rejects the item id ${id}, read as a setup code`)
    ok(broken((x) => { x.packs[0].id = 'pac-y' }).some((p) => p.includes('código de setup')), 'rejects a pack id read as a setup code')
    // The build validation (scripts/validate.mjs): `one` needs both lines as text, at least one with a command,
    // and an empty line only for a system turned off in `os`.
    const source = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data', 'catalog.json'), 'utf8'))
    const oneWith = (win: unknown, mac: unknown, os?: Record<string, number>) => {
      const copy = structuredClone(source)
      copy.items[0].i = { t: 'one', win, mac }
      if (os) copy.items[0].os = os
      else delete copy.items[0].os
      return validateBuild({ catalog: copy, stats: null }).filter((e: string) => e.startsWith(`item ${copy.items[0].id}`))
    }
    eq(oneWith('', 'brew install x', { win: 0 }), [], 'one with only the Mac line passes when Windows is off')
    eq(oneWith('winget install x', '', { mac: 0, linux: 0 }), [], 'one with only the Windows line passes when Mac and Linux are off')
    ok(oneWith('', 'brew install x').length > 0, 'one with an empty Windows line on an item that supports Windows is refused')
    ok(oneWith('winget install x', '', { mac: 0 }).length > 0, 'one with an empty Mac line on an item that supports Linux is refused')
    ok(oneWith('', ' ', { win: 0, mac: 0, linux: 0 }).length > 0, 'one with no command for any system is refused')
    ok(oneWith(undefined, 'brew install x', { win: 0 }).length > 0, 'one without the win key is refused')
    eq(catalogUrl({ site: 'https://exemplo.com.br/' }, {}), 'https://exemplo.com.br/catalog.json', 'endereço vem do campo site')
    eq(catalogUrl({ site: 'https://exemplo.com.br' }, { SPECIALIST_CATALOG_URL: 'https://outro.com/c.json' }), 'https://outro.com/c.json', 'SPECIALIST_CATALOG_URL tem prioridade')
    eq(catalogUrl({ site: undefined }, {}), null, 'sem endereço, não atualiza')
    const text = JSON.stringify(good)
    const fetchOk: any = async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/catalog.json', text: async () => text })
    const got = await downloadCatalog('https://exemplo.com.br/catalog.json', { fetchImpl: fetchOk })
    eq(got.catalog.items.length, good.items.length, 'baixa e valida um catálogo')
    const otherSite: any = async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/catalog.json', text: async () => JSON.stringify({ ...good, site: 'https://estranho.example' }) })
    await rejects(downloadCatalog('https://exemplo.com.br/catalog.json', { fetchImpl: otherSite, expectedSite: 'https://exemplo.com.br' }), 'recusa catálogo que aponta para outro site')
    const future: any = async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/catalog.json', text: async () => JSON.stringify({ ...good, updatedAt: '2999-01-01' }) })
    await rejects(downloadCatalog('https://exemplo.com.br/catalog.json', { fetchImpl: future }), 'recusa catálogo baixado com data no futuro')
    eq(validateCatalog({ ...good, updatedAt: '2999-01-01' }), [], 'o catálogo que vem junto não é recusado pela data')
    await rejects(downloadCatalog('http://exemplo.com.br/catalog.json', { fetchImpl: fetchOk }), 'recusa http')
    await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/c.json', text: async () => '<html>' })) as any }), 'recusa o que não é JSON')
    await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => ({ ok: true, status: 200, url: 'http://exemplo.com.br/c.json', text: async () => text })) as any }), 'recusa redirecionamento para http')
    await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => ({ ok: false, status: 404 })) as any }), 'erro do servidor vira mensagem')
    // The 5 MB limit counts bytes, also when the body comes as a stream, and a declared size stops it before reading.
    const multibyte = 'é'.repeat(Math.ceil((MAX_CATALOG_BYTES + 1) / 2))
    ok(multibyte.length < MAX_CATALOG_BYTES, 'fewer characters than the limit')
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => new Response(multibyte)) as any })).rejects.toThrow(/grande demais/)
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => ({ ok: true, status: 200, url: '', text: async () => multibyte })) as any })).rejects.toThrow(/grande demais/)
    let bodyRead = false
    const declared: any = async () => ({ ok: true, status: 200, url: '', headers: new Headers({ 'content-length': String(MAX_CATALOG_BYTES + 1) }), text: async () => ((bodyRead = true), text) })
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: declared })).rejects.toThrow(/grande demais/)
    ok(!bodyRead, 'a declared size above the limit stops before reading the body')
    eq((await downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => new Response(text)) as any })).catalog.items.length, good.items.length, 'a streamed body with accents still loads')
    // Redirects are followed by hand, and each new address is checked before the request.
    const calls: string[] = []
    const hops = (answers: Record<string, () => any>): any => async (url: string, init: RequestInit) => {
      calls.push(url)
      eq(init.redirect, 'manual', 'the download never lets fetch follow a redirect by itself')
      return answers[url]!()
    }
    const moved = (to: string) => () => new Response(null, { status: 301, headers: { location: to } })
    calls.length = 0
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: hops({ 'https://exemplo.com.br/c.json': moved('http://exemplo.com.br/c.json') }) })).rejects.toThrow(/fora do https/)
    eq(calls, ['https://exemplo.com.br/c.json'], 'a redirect to http is refused before any request to it')
    calls.length = 0
    const followed = await downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: hops({ 'https://exemplo.com.br/c.json': moved('/novo/c.json'), 'https://exemplo.com.br/novo/c.json': () => new Response(text) }) })
    ok(followed.catalog.items.length === good.items.length && calls.length === 2, 'a redirect to https on the same site is followed')
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => ({ ok: false, status: 0, type: 'opaqueredirect' })) as any })).rejects.toThrow(/não dá para conferir/)
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: (async () => new Response(null, { status: 302 })) as any })).rejects.toThrow(/sem dizer para onde/)
    const loop: any = async (url: string) => new Response(null, { status: 302, headers: { location: url } })
    await expect(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: loop })).rejects.toThrow(/redirecionamentos demais/)
    const basePath = CATALOG_PATH
    const cacheDir = join(TMP, 'cache')
    mkdirSync(cacheDir)
    writeFileSync(join(cacheDir, 'newer.json'), JSON.stringify({ ...good, updatedAt: new Date().toISOString() }))
    writeFileSync(join(cacheDir, 'older.json'), JSON.stringify({ ...good, updatedAt: '2000-01-01' }))
    writeFileSync(join(cacheDir, 'broken.json'), '{')
    eq(loadCatalog({ path: basePath, cachePath: join(cacheDir, 'newer.json') }).source, 'cache', 'usa a cópia baixada quando é mais nova')
    eq(loadCatalog({ path: basePath, cachePath: join(cacheDir, 'older.json') }).source, 'pacote', 'ignora cópia mais velha')
    ok(!!loadCatalog({ path: basePath, cachePath: join(cacheDir, 'broken.json') }).cacheProblem, 'cópia quebrada é avisada e ignorada')
    // updatedAt is compared as a date: an offset or milliseconds do not change the instant.
    const at = (name: string, updatedAt: string) => (writeFileSync(join(cacheDir, name), JSON.stringify({ ...good, updatedAt })), join(cacheDir, name))
    const bundled = at('bundled.json', '2025-06-01T05:00:00Z')
    eq(loadCatalog({ path: bundled, cachePath: at('offset.json', '2025-06-01T03:00:00-03:00') }).source, 'cache', 'a later instant written with an offset is newer')
    eq(loadCatalog({ path: bundled, cachePath: at('same.json', '2025-06-01T05:00:00.000Z') }).source, 'cache', 'the same instant with milliseconds is a tie, and the tie keeps the cache')
    eq(loadCatalog({ path: bundled, cachePath: at('before.json', '2025-06-01T04:00:00+00:00') }).source, 'pacote', 'an earlier instant keeps the package catalog')
  }, 30000)
})

describe('completePacks (site/account-page.md R11)', () => {
  const packs = [
    { id: 'a', mods: ['x', 'y'] },
    { id: 'b', mods: ['y'] },
    { id: 'empty', mods: [] },
    { id: 'c', mods: ['x', 'z'] },
  ]
  it('keeps the packs whose items are all in the list, in catalog order; an empty pack is never complete', () => {
    expect(completePacks(['y', 'x'], packs).map((p) => p.id)).toEqual(['a', 'b'])
    expect(completePacks(new Set(['z']), packs)).toEqual([])
    expect(completePacks([], packs)).toEqual([])
  })
})