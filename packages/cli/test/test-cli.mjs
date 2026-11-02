#!/usr/bin/env node
// Testes do terminal do Specialist Agent (sem framework). Rode com: node packages/cli/test/test-cli.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { loadCatalog, validateCatalog, normalizeCatalog, indexCatalog, downloadCatalog, catalogUrl, resolveChoice, matchesSearch, CATALOG_PATH } from '../src/catalog.mjs'
import { encodeSetup, decodeCode, isSetupCode } from '../src/codes.mjs'
import { resolveTargets, resolveDeps, suggest } from '../src/resolve.mjs'
import { verdict, parseGPU, detectHardware, applyOverrides, torchFor, pcKnown, parseOS } from '../src/hardware.mjs'
import { itemSteps, buildPlan, isManual, runText, cmdQuotes, marketplaceState, winMcp } from '../src/install.mjs'
import { prereqSteps, neededPrereqs } from '../src/prereqs.mjs'
import { proRepo, buyUrl, listPacks, planPackCopy, copyPackFiles, DEFAULT_PRO_REPO, SPONSORS_URL } from '../src/pro.mjs'
import { parseArgs, UsageError } from '../src/args.mjs'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(PKG, '..', '..')
const MAIN = join(PKG, 'src', 'main.mjs')
const TMP = mkdtempSync(join(tmpdir(), 'sa-cli-test-'))

let passed = 0
let failed = 0
function ok(cond, msg, extra = '') {
  if (cond) passed++
  else {
    failed++
    console.log(`  \x1b[31m✗ FALHOU\x1b[0m ${msg}${extra ? '\n      ' + extra : ''}`)
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const eq = (a, b, msg) => ok(same(a, b), msg, `esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`)
function throws(fn, msg, check = () => true) {
  try {
    fn()
    ok(false, msg, 'não deu erro')
  } catch (err) {
    ok(check(err), msg, String(err && err.message))
  }
}
async function rejects(promise, msg) {
  try {
    await promise
    ok(false, msg, 'não deu erro')
  } catch {
    ok(true, msg)
  }
}
const section = (t) => console.log(`\n${t}`)

const { catalog: cat } = loadCatalog({ cachePath: null })
const index = indexCatalog(cat)
const { byId } = index
const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'
const ctx = (os, extra = {}) => ({ os, base: BASE, home: H, torch: 'cpu', seen: new Set(), has: () => false, ...extra })
const cmds = (steps) => steps.filter((s) => s.type === 'shell').map((s) => s.cmd)

// Catálogo pequeno e inventado, para casos que o catálogo real não tem.
function fakeCatalog(itens, pacotes = []) {
  const base = { versao: 1, limiteEstrelas: 500, categorias: { codigo: 'Código' }, tipos: { plugin: 'Plugin', app: 'Programa' }, ambientes: { ccpc: { nome: 'Claude Code no PC', curto: 'Code no PC' }, app: { nome: 'Programa no PC', curto: 'Programa' } }, prerequisitos: { claude: 'Claude Code', git: 'Git' } }
  const full = { ...base, itens: itens.map((m) => ({ name: m.id.toUpperCase(), repo: 'dono/' + m.id, kind: 'plugin', env: ['ccpc'], cats: ['codigo'], gh: { estrelas: 1000 }, i: { t: 'info', msg: 'oi' }, ...m })), pacotes }
  return normalizeCatalog(full)
}

section('Catálogo')
ok(existsSync(CATALOG_PATH), 'existe catalog/catalog.json')
eq(validateCatalog(JSON.parse(readFileSync(CATALOG_PATH, 'utf8'))), [], 'o catálogo real passa na validação')
ok(cat.itens.length > 50 && cat.pacotes.length > 10, 'o catálogo tem itens e combos')
for (const id of ['framepack', 'ltx-desktop', 'upscayl', 'ollama', 'whisper', 'buzz', 'comfyui', 'comfyui-mcp', 'claude-motion', 'remotion-skills', 'rtvc', 'kokoro', 'threejs-game', 'terminal-browser', 'claude-squad', 'yt-dlp', 'roblox', 'voice-pro', 'yt-auto-dub', 'dyad']) {
  ok(!!byId[id], `o item ${id} existe`)
}
eq(resolveChoice('Programa', cat.tipos, 'tipo'), 'app', '--tipo aceita o nome "Programa"')
eq(resolveChoice('conector mcp', cat.tipos, 'tipo'), 'mcp', '--tipo aceita "conector mcp"')
eq(resolveChoice('vídeo', cat.categorias, 'categoria'), 'video', '--categoria aceita acento')
eq(resolveChoice('navegador', cat.ambientes, 'onde'), 'chat', '--onde aceita "navegador"')
eq(resolveChoice('xyz', cat.tipos, 'tipo'), null, 'valor desconhecido devolve null')
ok(matchesSearch(byId.kokoro, ['voz'], cat), 'a busca "voz" acha o Kokoro')
ok(!matchesSearch(byId.ollama, ['voz', 'piano'], cat), 'a busca exige todas as palavras')

section('Códigos de setup')
const code = encodeSetup(['ollama', 'open-webui'])
ok(code.startsWith('SA-'), 'o código começa com SA-')
eq(decodeCode(code), ['ollama', 'open-webui'], 'SA- volta para os mesmos ids')
const payload = code.slice(3)
eq(decodeCode('PLUG-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo antigo PLUG-')
eq(decodeCode('PAC-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo antigo PAC-')
eq(decodeCode('sa-' + payload), ['ollama', 'open-webui'], 'aceita o prefixo em minúsculas')
const siteCode = 'PLUG-' + btoa('kokoro,buzz').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
eq(decodeCode(siteCode), ['kokoro', 'buzz'], 'lê códigos gerados pelo site antigo')
eq(decodeCode(encodeSetup(cat.pacotes[0].mods)), cat.pacotes[0].mods, 'ida e volta com um combo inteiro')
eq(decodeCode('SA-%%%'), [], 'código inválido devolve lista vazia')
eq(decodeCode('SA-' + Buffer.from('ok,<script>').toString('base64url')), [], 'código com id estranho é recusado')
ok(isSetupCode(code) && !isSetupCode('ollama'), 'reconhece o que é código')

section('Dependências')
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

section('Alvos e combos')
const metodo = index.packById.metodo
eq(resolveTargets(['combo:metodo'], index).ids, metodo.mods, 'combo:<id> vira a lista do combo')
eq(resolveTargets(['metodo'], index).ids, metodo.mods, 'o id do combo sozinho também funciona')
eq(resolveTargets(['COMBO:metodo'], index).ids, metodo.mods, 'não diferencia maiúsculas')
eq(resolveTargets([encodeSetup(['ollama', 'buzz'])], index).ids, ['ollama', 'buzz'], 'código SA- como alvo')
eq(resolveTargets(['ollama', 'combo:ia-local'], index).ids, index.packById['ia-local'].mods, 'não repete itens')
r = resolveTargets(['olama'], index)
ok(r.ids.length === 0 && r.unknown.length === 1, 'id errado vira desconhecido')
ok(suggest('olama', cat).includes('ollama'), 'sugere "ollama" para "olama"')
r = resolveTargets([encodeSetup(['ollama', 'nao-existe'])], index)
ok(same(r.ids, ['ollama']) && r.unknown[0].fromCode, 'código com item que não existe é avisado')
r = resolveDeps(resolveTargets(['combo:canal'], index).ids, byId)
eq(r.ids, ['kokoro', 'remotion-skills', 'claude-motion', 'comfyui', 'comfyui-mcp'], 'combo canal com dependências na ordem')

section('Plano por sistema')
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
st = itemSteps(byId['yt-auto-dub'], ctx('linux'))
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

// Marketplace repetido entre itens: roda uma vez só e erro é tolerado.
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
const seen = new Set()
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

// Plano completo e pré-requisitos
plan = buildPlan(resolveTargets(['combo:canal'], index).ids, cat, index, { os: 'win', base: BASE, home: H, hasPrereq: () => false, has: (x) => x === 'winget' })
eq(plan.items.map((it) => it.m.id), ['kokoro', 'remotion-skills', 'claude-motion', 'comfyui', 'comfyui-mcp'], 'plano do combo canal na ordem')
eq(plan.items.find((it) => it.m.id === 'comfyui').why.id, 'comfyui-mcp', 'o plano diz por que o ComfyUI entrou')
eq(plan.prereqs.map((p) => p.id), ['git', 'uv', 'node', 'ffmpeg', 'espeak', 'claude'], 'pré-requisitos na ordem do site')
const preWin = plan.prereqSteps
ok(preWin.some((s) => s.file === 'winget' && s.args.includes('Git.Git')), 'Windows: Git pelo winget')
ok(preWin.some((s) => s.file === 'powershell' && s.args.at(-1) === 'irm https://astral.sh/uv/install.ps1 | iex'), 'Windows: uv pelo instalador oficial')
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

section('Vereditos (mesma regra do site)')
const profiles = {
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

section('Detecção de hardware')
eq([parseGPU('NVIDIA GeForce RTX 3060').brand, parseGPU('NVIDIA GeForce RTX 3060').vram], ['nvidia', 12], 'RTX 3060 de mesa = 12 GB')
eq(parseGPU('NVIDIA GeForce RTX 3050 Laptop GPU').vram, 4, 'RTX 3050 de notebook = 4 GB')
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
pc = applyOverrides({ os: 'win', brand: '', vram: null, ram: 8 }, { gpu: 'nvidia', vram: '8', ram: '16' })
eq([pc.brand, pc.vram, pc.ram], ['nvidia', 8, 16], '--gpu, --vram e --ram mandam')
eq(applyOverrides({ os: 'win', brand: 'nvidia', vram: 8, ram: 8 }, { gpu: 'none' }).vram, 0, '--gpu none zera a placa')
eq(applyOverrides({ os: 'win', brand: 'nvidia', vram: 8, ram: 8 }, { gpu: 'amd' }).vram, null, 'trocar a marca sem --vram deixa a memória em aberto')
throws(() => applyOverrides({}, { gpu: 'voodoo' }), '--gpu inválido dá erro', (e) => e.userInput)
throws(() => applyOverrides({}, { vram: 'muito' }), '--vram inválido dá erro', (e) => e.userInput)
eq(parseOS('Windows'), 'win', '--sistema aceita "Windows"')

section('Validação e atualização do catálogo')
const good = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'))
const broken = (fn) => {
  const copy = structuredClone(good)
  fn(copy)
  return validateCatalog(copy)
}
ok(broken((x) => { x.itens[0].i = { t: 'repo', url: 'https://github.com/a/b', dir: '../fora' } }).length > 0, 'recusa pasta com ".."')
ok(broken((x) => { x.itens[0].i = { t: 'repo', url: 'http://github.com/a/b', dir: 'b' } }).length > 0, 'recusa repositório sem https')
ok(broken((x) => { x.itens[0].i = { t: 'rodar-tudo' } }).length > 0, 'recusa jeito de instalar desconhecido')
ok(broken((x) => { x.versao = 99 }).length > 0, 'recusa catálogo de versão mais nova')
ok(broken((x) => { x.itens[0].deps = ['nao-existe'] }).length > 0, 'recusa dependência que não existe')
ok(broken((x) => { x.pacotes[0].mods.push('nao-existe') }).length > 0, 'recusa combo com item que não existe')
ok(broken((x) => { x.itens[1].id = x.itens[0].id }).length > 0, 'recusa id repetido')
eq(catalogUrl({ site: 'https://exemplo.com.br/' }, {}), 'https://exemplo.com.br/catalog.json', 'endereço vem do campo site')
eq(catalogUrl({ site: 'https://exemplo.com.br' }, { SPECIALIST_CATALOG_URL: 'https://outro.com/c.json' }), 'https://outro.com/c.json', 'SPECIALIST_CATALOG_URL tem prioridade')
eq(catalogUrl({ site: null }, {}), null, 'sem endereço, não atualiza')
const text = JSON.stringify(good)
const fetchOk = async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/catalog.json', text: async () => text })
const got = await downloadCatalog('https://exemplo.com.br/catalog.json', { fetchImpl: fetchOk })
eq(got.catalog.itens.length, good.itens.length, 'baixa e valida um catálogo')
await rejects(downloadCatalog('http://exemplo.com.br/catalog.json', { fetchImpl: fetchOk }), 'recusa http')
await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: async () => ({ ok: true, status: 200, url: 'https://exemplo.com.br/c.json', text: async () => '<html>' }) }), 'recusa o que não é JSON')
await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: async () => ({ ok: true, status: 200, url: 'http://exemplo.com.br/c.json', text: async () => text }) }), 'recusa redirecionamento para http')
await rejects(downloadCatalog('https://exemplo.com.br/c.json', { fetchImpl: async () => ({ ok: false, status: 404 }) }), 'erro do servidor vira mensagem')
const basePath = CATALOG_PATH
const cacheDir = join(TMP, 'cache')
mkdirSync(cacheDir)
writeFileSync(join(cacheDir, 'newer.json'), JSON.stringify({ ...good, atualizadoEm: '2099-01-01' }))
writeFileSync(join(cacheDir, 'older.json'), JSON.stringify({ ...good, atualizadoEm: '2000-01-01' }))
writeFileSync(join(cacheDir, 'broken.json'), '{')
eq(loadCatalog({ path: basePath, cachePath: join(cacheDir, 'newer.json') }).source, 'cache', 'usa a cópia baixada quando é mais nova')
eq(loadCatalog({ path: basePath, cachePath: join(cacheDir, 'older.json') }).source, 'pacote', 'ignora cópia mais velha')
ok(!!loadCatalog({ path: basePath, cachePath: join(cacheDir, 'broken.json') }).cacheProblem, 'cópia quebrada é avisada e ignorada')

section('Pro (sem internet)')
eq(proRepo({}), DEFAULT_PRO_REPO, 'repositório padrão do Pro')
eq(proRepo({ SPECIALIST_PRO_REPO: 'outra/conta' }), 'outra/conta', 'SPECIALIST_PRO_REPO troca o repositório')
throws(() => proRepo({ SPECIALIST_PRO_REPO: 'x; rm -rf /' }), 'recusa repositório estranho')
eq(buyUrl({ SPECIALIST_PRO_URL: 'https://loja.exemplo/pro' }), 'https://loja.exemplo/pro', 'link de compra opcional')
eq(buyUrl({ SPECIALIST_PRO_URL: 'javascript:alert(1)' }), null, 'recusa link de compra estranho')
ok(SPONSORS_URL === 'https://github.com/sponsors/HerbertJulio', 'link do GitHub Sponsors')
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
eq(packs.find((p) => p.name === 'pix').description, 'Pix e Asaas', 'lê a descrição do pack.json')
const project = join(TMP, 'projeto')
put(join(project, '.claude', 'agents', 'pix.md'), 'meu agente pix editado')
put(join(project, '.claude', 'skills', 'cobranca', 'SKILL.md'), 'skill cobranca')
let files = planPackCopy([packs.find((p) => p.name === 'pix')], project)
eq(files.map((f) => f.state).sort(), ['conflict', 'same'], 'separa arquivo igual de arquivo diferente')
if (linked) ok(!files.some((f) => f.rel.endsWith('atalho.md')), 'atalhos (links) não são copiados')
let res = await copyPackFiles(files, async () => 'no')
eq(readFileSync(join(project, '.claude', 'agents', 'pix.md'), 'utf8'), 'meu agente pix editado', 'sem permissão, não substitui')
eq([res.kept.length, res.same.length, res.copied.length], [1, 1, 0], 'resumo sem substituir')
files = planPackCopy(packs, project)
ok(files.filter((f) => f.rel.endsWith('pix.md')).length === 2, 'dois pacotes com o mesmo arquivo aparecem')
const asked = []
res = await copyPackFiles(files, async (f) => {
  asked.push(f.rel)
  return 'all'
})
eq(asked.length, 1, '"todos" responde de uma vez')
eq(readFileSync(join(project, '.claude', 'agents', 'lgpd.md'), 'utf8'), 'agente lgpd', 'copia arquivo novo')
eq(readFileSync(join(project, '.claude', 'agents', 'pix.md'), 'utf8'), 'agente pix v2', 'com "todos", substitui o que já existia')

section('Argumentos')
eq(parseArgs(['instalar', 'ollama', '--sim', '--gpu=nvidia', '--vram', '8', '-y']).flags, { sim: true, gpu: 'nvidia', vram: '8' }, 'lê opções em português e inglês')
eq(parseArgs(['catalog', '--type', 'mod', '--all']).flags, { tipo: 'mod', todos: true }, 'apelidos em inglês')
throws(() => parseArgs(['instalar', '--xpto']), 'opção desconhecida dá erro', (e) => e instanceof UsageError)
throws(() => parseArgs(['catalogo', '--tipo']), 'opção sem valor dá erro', (e) => e instanceof UsageError)

section('Terminal (comandos de verdade, só leitura)')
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
o = sh('install', 'ollama', 'terminal-browser', '--dry-run', '--sistema', 'win')
ok(o.code === 0 && o.out.includes('powershell -NoProfile') && o.out.includes('Pulados neste sistema'), 'install --dry-run --sistema win')
o = sh('instalar', encodeSetup(['kokoro']), '--simular', '--sistema', 'mac')
ok(o.code === 0 && o.out.includes('uv pip install --torch-backend=auto "kokoro>=0.9.4" soundfile'), 'instalar com código SA-')
o = sh('instalar', 'ollama', '--sistema', 'win')
ok(o.code === 1 && o.out.includes('--simular'), '--sistema sem --simular é recusado')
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
o = sh('pro')
ok(o.code === 0 && o.out.includes('https://github.com/sponsors/HerbertJulio') && o.out.includes('Pix'), 'pro explica como ter acesso')
o = sh('pro', 'xpto')
ok(o.code === 1, 'pro com subcomando errado')
o = sh('ollama')
ok(o.code === 1 && o.out.includes('catalogo ollama'), 'comando desconhecido que é um id dá a dica certa')
ok(!existsSync(join(home, 'SpecialistAgent')) && !existsSync(join(home, '.specialist-agent')), 'nada foi criado na pasta do usuário')

// Conector MCP: o agente busca, vê packs e manda pedidos para o app (sem instalar sozinho).
{
  const { createTools, handleMessage, expandIds, TOOLS } = await import('../src/mcp.mjs')
  const { catalog } = loadCatalog()
  let aberto = null
  const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: 'nvidia', vram: 8, ram: 16 }), open: (url) => ((aberto = url), true) })
  const init = handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, tools, 'v1')
  ok(init.result.protocolVersion === '2025-06-18' && init.result.capabilities.tools, 'mcp: initialize responde com tools')
  ok(handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, tools, 'v1') === null, 'mcp: notificação não tem resposta')
  ok(handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, tools, 'v1').result.tools.length === TOOLS.length, 'mcp: lista as ferramentas')
  ok(handleMessage({ jsonrpc: '2.0', id: 3, method: 'x' }, tools, 'v1').error.code === -32601, 'mcp: método desconhecido dá erro')
  const busca = JSON.parse(handleMessage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1').result.content[0].text)
  ok(busca.items.some((i) => i.id === 'roblox-studio') && busca.items.every((i) => 'security' in i), 'mcp: busca acha Roblox com o selo de segurança')
  const plano = tools.install_plan({ ids: ['pack:jogos-roblox', 'nao-existe'] })
  ok(plano.items.length >= 3 && plano.unknown.includes('nao-existe') && plano.system === 'win', 'mcp: plano expande o pack e avisa id desconhecido')
  const app = tools.open_in_app({ ids: ['emil'] })
  ok(app.opened && aberto === 'specialist-agent://install?ids=emil', 'mcp: manda o pedido para o app pelo link specialist-agent://')
  ok(tools.get_item({ id: 'ollama' }).runsOnThisPC.verdict, 'mcp: detalhe diz se roda no PC')
  ok(expandIds(['combo:canal'], indexCatalog(catalog)).ids.length > 1, 'mcp: combo: também vira itens')
}

rmSync(TMP, { recursive: true, force: true })
console.log(`\n${passed} passaram, ${failed} falharam`)
process.exit(failed ? 1 : 0)
