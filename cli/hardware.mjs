// Detecta a placa de vídeo e a memória, e diz se cada programa roda bem (mesma regra do site).
import { spawnSync } from 'node:child_process'
import { totalmem } from 'node:os'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const OS_NAMES = { win: 'Windows', mac: 'Mac', linux: 'Linux' }
export const BRAND_NAMES = { nvidia: 'Placa NVIDIA', amd: 'Placa AMD', intel: 'Placa Intel', apple: 'Mac com chip Apple', none: 'Sem placa de vídeo' }

export function currentOS(platform = process.platform) {
  if (platform === 'win32') return 'win'
  if (platform === 'darwin') return 'mac'
  return 'linux'
}

const OS_WORDS = { win: 'win', windows: 'win', mac: 'mac', macos: 'mac', osx: 'mac', linux: 'linux' }
export function parseOS(value) {
  const os = OS_WORDS[String(value || '').toLowerCase()]
  if (!os) throw Object.assign(new Error(`Sistema desconhecido: "${value}". Use win, mac ou linux.`), { userInput: true })
  return os
}

// Memória de vídeo por modelo (as mesmas tabelas do site).
const NV = { '1050': 2, '1050 ti': 4, '1060': 6, '1070': 8, '1070 ti': 8, '1080': 8, '1080 ti': 11, '1630': 4, '1650': 4, '1650 super': 4, '1660': 6, '1660 super': 6, '1660 ti': 6, '2060': 6, '2060 super': 8, '2070': 8, '2070 super': 8, '2080': 8, '2080 super': 8, '2080 ti': 11, '3050': 8, '3060': 12, '3060 ti': 8, '3070': 8, '3070 ti': 8, '3080': 10, '3080 ti': 12, '3090': 24, '3090 ti': 24, '4060': 8, '4060 ti': 8, '4070': 12, '4070 super': 12, '4070 ti': 12, '4070 ti super': 16, '4080': 16, '4080 super': 16, '4090': 24, '5050': 8, '5060': 8, '5060 ti': 16, '5070': 12, '5070 ti': 16, '5080': 16, '5090': 32 }
const NVL = { '1650': 4, '1660 ti': 6, '2050': 4, '2060': 6, '2070': 8, '2080': 8, '3050': 4, '3050 ti': 4, '3060': 6, '3070': 8, '3070 ti': 8, '3080': 8, '3080 ti': 16, '4050': 6, '4060': 8, '4070': 8, '4080': 12, '4090': 16, '5050': 8, '5060': 8, '5070': 8, '5070 ti': 12, '5080': 16, '5090': 24 }
const NV_VAR = { '1060': '3 ou 6 GB', '2060': '6 ou 12 GB', '3050': '6 ou 8 GB', '3060': '8 ou 12 GB', '3080': '10 ou 12 GB', '4060 ti': '8 ou 16 GB', '5060 ti': '8 ou 16 GB' }
const AMD = { '570': 4, '580': 8, '590': 8, '5500 xt': 8, '5600 xt': 6, '5700': 8, '5700 xt': 8, '6400': 4, '6500 xt': 4, '6600': 8, '6600 xt': 8, '6650 xt': 8, '6700': 10, '6700 xt': 12, '6750 xt': 12, '6800': 16, '6800 xt': 16, '6900 xt': 16, '6950 xt': 16, '7600': 8, '7600 xt': 16, '7700 xt': 12, '7800 xt': 16, '7900 gre': 16, '7900 xt': 20, '7900 xtx': 24, '9060 xt': 16, '9070': 16, '9070 xt': 16 }
const ARC = { a310: 4, a380: 6, a580: 8, a750: 8, a770: 16, b570: 10, b580: 12 }

// Lê o nome de uma placa e deduz marca e memória. vram null = não sei.
export function parseGPU(raw) {
  const s = String(raw || '').replace(/\((R|TM|C)\)/gi, ' ')
  const out = { brand: '', vram: null, gpu: '', note: '' }
  if (!s.trim()) return out
  const laptop = /laptop|mobile|max-q/i.test(s)
  let m
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(s)) {
    out.brand = 'nvidia'
    m = s.match(/\b(RTX|GTX)\s*(\d{3,4})(\s*Ti)?(\s*SUPER)?/i)
    if (m) {
      const key = m[2] + (m[3] ? ' ti' : '') + (m[4] ? ' super' : '')
      out.gpu = m[1].toUpperCase() + ' ' + m[2] + (m[3] ? ' Ti' : '') + (m[4] ? ' Super' : '') + (laptop ? ' (notebook)' : '')
      const v = (laptop ? NVL[key] : undefined) ?? NV[key]
      if (v != null) out.vram = v
      if (!laptop && NV_VAR[key]) out.note = 'Existe versão de ' + NV_VAR[key] + '. Confira.'
    } else out.gpu = 'NVIDIA'
  } else if ((/apple/i.test(s) || /\bM[1-9]\b/.test(s)) && !/intel|radeon/i.test(s)) {
    out.brand = 'apple'
    out.gpu = 'Chip Apple'
    out.note = 'No Mac, a placa usa a memória do sistema.'
  } else if (/radeon|\bamd\b|\bati\b/i.test(s)) {
    out.brand = 'amd'
    m = s.match(/\bRX\s*(\d{3,4})\s*(XTX|XT|GRE)?/i)
    if (m) {
      const key = m[1] + (m[2] ? ' ' + m[2].toLowerCase() : '')
      out.gpu = 'Radeon RX ' + m[1] + (m[2] ? ' ' + m[2].toUpperCase() : '')
      if (AMD[key] != null) out.vram = AMD[key]
    } else {
      out.gpu = 'Radeon integrada'
      out.vram = 0
    }
  } else if (/intel/i.test(s)) {
    out.brand = 'intel'
    m = s.match(/\bArc\s*(A|B)\s*(\d{3})/i)
    if (m) {
      const key = (m[1] + m[2]).toLowerCase()
      out.gpu = 'Intel Arc ' + m[1].toUpperCase() + m[2]
      if (ARC[key] != null) out.vram = ARC[key]
    } else {
      out.gpu = 'Intel integrada'
      out.vram = 0
      out.note = 'Se o seu computador também tem placa NVIDIA ou AMD, informe com --gpu e --vram.'
    }
  }
  return out
}

// "NVIDIA GeForce RTX 3060, 12288" (MiB) -> [{ name, vram }]
export function parseNvidiaSmi(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.split(','))
    .filter((p) => p.length >= 2 && p[0].trim())
    .map((p) => ({ name: p[0].trim(), vram: Math.round(parseFloat(p[1]) / 1024) }))
    .filter((g) => Number.isFinite(g.vram))
}

// Saída do PowerShell (Win32_VideoController). AdapterRAM para em 4 GB, então é aproximado.
export function parseWinVideo(json) {
  let data
  try {
    data = JSON.parse(String(json || '').trim() || 'null')
  } catch {
    return []
  }
  const list = Array.isArray(data) ? data : data ? [data] : []
  return list
    .filter((a) => a && a.Name)
    .map((a) => {
      const p = parseGPU(a.Name)
      const gb = Number(a.AdapterRAM) > 0 ? Number(a.AdapterRAM) / 2 ** 30 : null
      let vram = p.vram
      if (vram == null && gb != null) vram = gb >= 3.9 ? 4 : Math.round(gb)
      return { name: String(a.Name).trim(), brand: p.brand, vram, approx: true, note: p.note || (gb != null && gb >= 3.9 && p.vram == null ? 'O Windows só informa até 4 GB. Se a sua placa tiver mais, use --vram.' : '') }
    })
}

export function parseLspci(text) {
  const out = []
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/(?:VGA compatible controller|3D controller|Display controller)[^:]*:\s*(.+)$/i)
    if (m) out.push(m[1].trim())
  }
  return out
}

const sizeGB = (s) => {
  const m = String(s || '').match(/([\d.,]+)\s*(GB|MB)/i)
  if (!m) return null
  const n = parseFloat(m[1].replace(',', '.'))
  return m[2].toUpperCase() === 'MB' ? Math.round(n / 1024) : Math.round(n)
}

// Saída de "system_profiler SPDisplaysDataType -json" no Mac.
export function parseMacDisplays(json) {
  let data
  try {
    data = JSON.parse(String(json || '') || '{}')
  } catch {
    return []
  }
  return (data.SPDisplaysDataType || []).map((d) => {
    const name = String(d.sppci_model || d._name || '').trim()
    const vendor = String(d.spdisplays_vendor || d.sppci_vendor || '')
    if (/apple/i.test(name) || /apple/i.test(vendor)) return { name: name || 'Chip Apple', brand: 'apple', vram: null, approx: false, note: '' }
    const p = parseGPU(name)
    const vram = sizeGB(d.spdisplays_vram) ?? (d.spdisplays_vram_shared ? 0 : p.vram)
    return { name, brand: p.brand, vram, approx: false, note: '' }
  })
}

// Escolhe a placa principal: NVIDIA primeiro, depois a que tem mais memória.
function pickBest(list) {
  const score = (g) => (!g.brand ? -1 : (g.brand === 'nvidia' ? 1000 : g.brand === 'apple' ? 500 : 0) + (g.vram || 0))
  const ok = list.filter((g) => g.brand)
  return ok.length ? ok.sort((a, b) => score(b) - score(a))[0] : null
}

function capture(file, args, timeout = 15000) {
  try {
    const r = spawnSync(file, args, { encoding: 'utf8', timeout, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    return { status: r.status, stdout: r.stdout || '' }
  } catch {
    return { status: null, stdout: '' }
  }
}

const VENDORS = { '0x10de': 'nvidia', '0x1002': 'amd', '0x8086': 'intel' }
const linuxSys = {
  // Sem lspci: lê o fabricante direto do /sys.
  pciGPUs() {
    const root = '/sys/bus/pci/devices'
    const out = []
    try {
      for (const dev of readdirSync(root)) {
        const cls = readFileSync(join(root, dev, 'class'), 'utf8').trim()
        if (!/^0x03(00|02|80)/.test(cls)) continue
        const brand = VENDORS[readFileSync(join(root, dev, 'vendor'), 'utf8').trim()]
        if (brand) out.push({ name: '', brand, vram: brand === 'intel' ? 0 : null, approx: true, note: '' })
      }
    } catch {}
    return out
  },
  amdVram() {
    try {
      for (const card of readdirSync('/sys/class/drm')) {
        const f = join('/sys/class/drm', card, 'device', 'mem_info_vram_total')
        if (existsSync(f)) {
          const gb = Math.round(Number(readFileSync(f, 'utf8').trim()) / 2 ** 30)
          if (gb > 0) return gb
        }
      }
    } catch {}
    return null
  },
}

function nvidiaSmi(run, os) {
  const args = ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']
  let r = run('nvidia-smi', args)
  const legacy = 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'
  if (r.status !== 0 && os === 'win' && existsSync(legacy)) r = run(legacy, args)
  if (r.status !== 0) return null
  const gpus = parseNvidiaSmi(r.stdout).sort((a, b) => b.vram - a.vram)
  return gpus[0] || null
}

// Detecta o computador. "run" e "sys" podem ser trocados nos testes.
export function detectHardware({ os = currentOS(), run = capture, mem = totalmem(), arch = process.arch, sys = linuxSys } = {}) {
  const pc = { os, brand: '', vram: null, ram: Math.round(mem / 2 ** 30), name: '', source: '', approx: false, note: '' }
  if (os === 'win' || os === 'linux') {
    const g = nvidiaSmi(run, os)
    if (g) return { ...pc, brand: 'nvidia', vram: g.vram, name: g.name, source: 'nvidia-smi' }
  }
  if (os === 'win') {
    const r = run('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json'])
    const best = r.status === 0 ? pickBest(parseWinVideo(r.stdout)) : null
    return best ? { ...pc, ...best, source: 'Windows' } : pc
  }
  if (os === 'mac') {
    const r = run('system_profiler', ['SPDisplaysDataType', '-json'], 30000)
    const best = r.status === 0 ? pickBest(parseMacDisplays(r.stdout)) : null
    if (best) return { ...pc, ...best, source: 'system_profiler' }
    if (arch === 'arm64') return { ...pc, brand: 'apple', name: 'Chip Apple', source: 'processador' }
    return pc
  }
  const r = run('lspci', [])
  let list = r.status === 0 ? parseLspci(r.stdout).map((name) => ({ name, approx: true, ...parseGPU(name) })) : []
  let source = 'lspci'
  if (!list.some((g) => g.brand)) {
    list = sys.pciGPUs()
    source = '/sys'
  }
  const best = pickBest(list)
  if (!best) return pc
  if (best.brand === 'amd' && best.gpu !== 'Radeon integrada') {
    const v = sys.amdVram()
    if (v) Object.assign(best, { vram: v, approx: false })
  }
  return { ...pc, name: best.name, brand: best.brand, vram: best.vram, approx: !!best.approx, note: best.note || '', source }
}

const inputError = (msg) => Object.assign(new Error(msg), { userInput: true })

const GPU_WORDS = { nvidia: 'nvidia', geforce: 'nvidia', rtx: 'nvidia', amd: 'amd', radeon: 'amd', intel: 'intel', apple: 'apple', mac: 'apple', none: 'none', nenhuma: 'none', sem: 'none', nao: 'none', integrada: 'none' }

// Aplica o que a pessoa informou com --gpu, --vram e --ram.
export function applyOverrides(pc, { gpu, vram, ram } = {}) {
  const out = { ...pc }
  if (gpu != null && gpu !== true) {
    const b = GPU_WORDS[String(gpu).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]
    if (!b) throw inputError(`Placa desconhecida: "${gpu}". Use nvidia, amd, intel, apple ou none.`)
    if (b !== out.brand) Object.assign(out, { name: '', vram: null, approx: false, note: '' })
    out.brand = b
    out.source = 'informado'
    if (b === 'none') out.vram = 0
  }
  const num = (v, flag) => {
    const n = Number(String(v).replace(',', '.'))
    if (v === true || !Number.isFinite(n) || n < 0 || n > 1024) throw inputError(`${flag} precisa de um número em GB, por exemplo ${flag} 8`)
    return n
  }
  if (vram != null) Object.assign(out, { vram: num(vram, '--vram'), approx: false })
  if (ram != null) out.ram = num(ram, '--ram')
  return out
}

export const pcKnown = (pc) => !!(pc && pc.brand) && (pc.vram != null || pc.brand === 'apple')

// Mesma regra do verdict() do site.
export function verdict(m, pc, byId) {
  const r = m.req || {}
  if (r.from && byId && byId[r.from]) {
    const base = byId[r.from]
    const v = verdict(base, pc, byId)
    return { k: v.k, t: v.t, d: 'Depende do ' + base.name + '. ' + v.d }
  }
  const os = pc && pc.os
  if (os && m.os && !m.os[os]) return { k: 'no', t: 'Sem versão para ' + OS_NAMES[os], d: 'Este projeto não roda em ' + OS_NAMES[os] + (os === 'win' && /WSL/.test(m.note || '') ? ', só pelo WSL.' : '.') }
  if (!m.env.includes('app')) return { k: 'addon', t: 'Funciona em qualquer PC', d: 'Quem faz o trabalho pesado é o Claude.' }
  if (!r.v && !r.r) return { k: 'ok', t: 'Roda em qualquer PC', d: 'Não depende da placa de vídeo.' }
  if (!pcKnown(pc)) return { k: 'none', t: 'Configure seu PC para saber', d: 'Ideal: placa com ' + r.r + ' GB' + (r.gpu === 'nvidia' ? ' NVIDIA' : '') + ' e ' + r.ram + ' GB de RAM.' }
  const b = pc.brand
  const ram = pc.ram == null ? null : +pc.ram
  if (b === 'apple' && ram === null) return { k: 'none', t: 'Informe a memória do Mac', d: 'No Mac, a placa usa a memória do sistema.' }
  const v = b === 'apple' ? Math.floor(ram * 0.65) : +pc.vram
  const okBrand = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
  const cpuRes = r.cpuFast
    ? { k: 'ok', t: 'Roda bem até sem placa', d: 'É leve e usa o processador.' }
    : { k: 'slow', t: 'Roda, mas devagar', d: 'Vai usar o processador. Serve para testar e para trechos curtos.' }
  if (!okBrand) return r.cpu ? cpuRes : { k: 'no', t: 'Não roda bem no seu PC', d: r.gpu === 'nvidia' ? 'Precisa de placa NVIDIA.' : 'Precisa de placa NVIDIA ou Mac com chip Apple.' }
  if (v < (r.v || 1)) {
    if (r.cpu) return cpuRes
    return { k: 'no', t: 'Não roda no seu PC', d: 'Pede pelo menos ' + r.v + ' GB de placa' + (b === 'apple' ? ' (no Mac, a memória é dividida com o sistema)' : '') + '.' }
  }
  if (v < r.r) return { k: 'slow', t: 'Roda, mas no limite', d: 'Funciona em modo econômico. O ideal são ' + r.r + ' GB de placa.' }
  if (ram !== null && ram < r.ram) return { k: 'slow', t: 'Roda, mas a RAM é pouca', d: 'O ideal são ' + r.ram + ' GB de RAM.' }
  return { k: 'ok', t: 'Roda bem no seu PC', d: 'Sua máquina atende ao recomendado.' + (ram === null ? ' Informe a RAM para conferir tudo.' : '') }
}

// {TORCH} vira "cuda" com placa NVIDIA no Windows ou Linux; senão "cpu".
export const torchFor = (os, pc) => ((os === 'win' || os === 'linux') && pc && pc.brand === 'nvidia' ? 'cuda' : 'cpu')

export function describeGPU(pc) {
  if (!pc.brand) return 'não identificada'
  if (pc.brand === 'none') return 'sem placa de vídeo'
  if (pc.brand === 'apple') {
    const usable = pc.ram ? ` · uns ${Math.floor(pc.ram * 0.65)} GB da memória ficam para a IA` : ''
    return (pc.name || 'Chip Apple') + usable
  }
  const name = pc.name || BRAND_NAMES[pc.brand]
  if (pc.vram == null) return name + ' · memória da placa desconhecida'
  if (pc.vram === 0) return name + ' · sem memória de vídeo própria'
  return `${name} · ${pc.vram} GB${pc.approx ? ' (estimado)' : ''}`
}
