// GPU and memory: reads GPU names and says whether each program runs well (the same rule on the site, in the app and in the terminal).
import { textsIn, type CoreLang } from './lang.ts'
import type { CatalogItem, OS, PC, Verdict } from './types.ts'

export const OS_NAMES: Record<OS, string> = { win: 'Windows', mac: 'Mac', linux: 'Linux' }
export const BRAND_NAMES: Record<string, string> = { nvidia: 'Placa NVIDIA', amd: 'Placa AMD', intel: 'Placa Intel', apple: 'Mac com chip Apple', none: 'Sem placa de vídeo' }
const BRAND_NAMES_EN: Record<string, string> = { nvidia: 'NVIDIA card', amd: 'AMD card', intel: 'Intel card', apple: 'Mac with an Apple chip', none: 'No graphics card' }

export function currentOS(platform: string): OS {
  if (platform === 'win32') return 'win'
  if (platform === 'darwin') return 'mac'
  return 'linux'
}

const OS_WORDS: Record<string, OS> = { win: 'win', windows: 'win', mac: 'mac', macos: 'mac', osx: 'mac', linux: 'linux' }

/** Error caused by what the user typed (the terminal shows it without "Algo deu errado"). */
export const inputError = (msg: string) => Object.assign(new Error(msg), { userInput: true })

export function parseOS(value: unknown, lang: CoreLang = 'pt'): OS {
  const T = textsIn(lang)
  const os = OS_WORDS[String(value || '').toLowerCase()]
  if (!os) throw inputError(T(`Sistema desconhecido: "${String(value)}". Use win, mac ou linux.`, `Unknown system: "${String(value)}". Use win, mac or linux.`))
  return os
}

// Video memory per model. The site reads the same tables (GPU_TABLES): a new generation needs a row here only.
const NV: Record<string, number> = { '1050': 2, '1050 ti': 4, '1060': 6, '1070': 8, '1070 ti': 8, '1080': 8, '1080 ti': 11, '1630': 4, '1650': 4, '1650 super': 4, '1660': 6, '1660 super': 6, '1660 ti': 6, '2060': 6, '2060 super': 8, '2070': 8, '2070 super': 8, '2080': 8, '2080 super': 8, '2080 ti': 11, '3050': 8, '3060': 12, '3060 ti': 8, '3070': 8, '3070 ti': 8, '3080': 10, '3080 ti': 12, '3090': 24, '3090 ti': 24, '4060': 8, '4060 ti': 8, '4070': 12, '4070 super': 12, '4070 ti': 12, '4070 ti super': 16, '4080': 16, '4080 super': 16, '4090': 24, '5050': 8, '5060': 8, '5060 ti': 16, '5070': 12, '5070 ti': 16, '5080': 16, '5090': 32 }
const NVL: Record<string, number> = { '1650': 4, '1660 ti': 6, '2050': 4, '2060': 6, '2070': 8, '2080': 8, '3050': 4, '3050 ti': 4, '3060': 6, '3070': 8, '3070 ti': 8, '3080': 8, '3080 ti': 16, '4050': 6, '4060': 8, '4070': 8, '4080': 12, '4090': 16, '5050': 8, '5060': 8, '5070': 8, '5070 ti': 12, '5080': 16, '5090': 24 }
// desktop models sold with two memory sizes
const NV_VAR: Record<string, readonly [number, number]> = { '1060': [3, 6], '2060': [6, 12], '3050': [6, 8], '3060': [8, 12], '3080': [10, 12], '4060 ti': [8, 16], '5060 ti': [8, 16] }
const AMD: Record<string, number> = { '570': 4, '580': 8, '590': 8, '5500 xt': 8, '5600 xt': 6, '5700': 8, '5700 xt': 8, '6400': 4, '6500 xt': 4, '6600': 8, '6600 xt': 8, '6650 xt': 8, '6700': 10, '6700 xt': 12, '6750 xt': 12, '6800': 16, '6800 xt': 16, '6900 xt': 16, '6950 xt': 16, '7600': 8, '7600 xt': 16, '7700 xt': 12, '7800 xt': 16, '7900 gre': 16, '7900 xt': 20, '7900 xtx': 24, '9060 xt': 16, '9070': 16, '9070 xt': 16 }
const ARC: Record<string, number> = { a310: 4, a380: 6, a580: 8, a750: 8, a770: 16, b570: 10, b580: 12 }

/** GB of video memory per model: NVIDIA desktop (`NV`) and laptop (`NVL`), the two sizes of a desktop model (`NV_VAR`), AMD RX and Intel Arc. */
export const GPU_TABLES: {
  readonly NV: Readonly<Record<string, number>>
  readonly NVL: Readonly<Record<string, number>>
  readonly NV_VAR: Readonly<Record<string, readonly [number, number]>>
  readonly AMD: Readonly<Record<string, number>>
  readonly ARC: Readonly<Record<string, number>>
} = { NV, NVL, NV_VAR, AMD, ARC }

/** The model number of an Apple chip in a GPU name ("Apple M2 Pro"). */
export const APPLE_CHIP = /\bM[1-9]\b/

export interface ParsedGPU {
  brand: string
  vram: number | null
  gpu: string
  note: string
}

/** Reads the name of a GPU and infers brand and memory. vram null = unknown. */
export function parseGPU(raw: unknown): ParsedGPU {
  const s = String(raw || '').replace(/\((R|TM|C)\)/gi, ' ')
  const out: ParsedGPU = { brand: '', vram: null, gpu: '', note: '' }
  if (!s.trim()) return out
  const laptop = /laptop|mobile|max-q/i.test(s)
  let m: RegExpMatchArray | null
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(s)) {
    out.brand = 'nvidia'
    m = s.match(/\b(RTX|GTX)\s*(\d{3,4})(\s*Ti)?(\s*SUPER)?/i)
    if (m) {
      const key = m[2]! + (m[3] ? ' ti' : '') + (m[4] ? ' super' : '')
      out.gpu = m[1]!.toUpperCase() + ' ' + m[2] + (m[3] ? ' Ti' : '') + (m[4] ? ' Super' : '') + (laptop ? ' (notebook)' : '')
      const v = (laptop ? NVL[key] : undefined) ?? NV[key]
      if (v != null) out.vram = v
      const sizes = laptop ? undefined : NV_VAR[key]
      if (sizes) out.note = `Existe versão de ${sizes[0]} ou ${sizes[1]} GB. Confira.`
    } else out.gpu = 'NVIDIA'
  } else if ((/apple/i.test(s) || APPLE_CHIP.test(s)) && !/intel|radeon/i.test(s)) {
    out.brand = 'apple'
    out.gpu = 'Chip Apple'
    out.note = 'No Mac, a placa usa a memória do sistema.'
  } else if (/radeon|\bamd\b|\bati\b/i.test(s)) {
    out.brand = 'amd'
    m = s.match(/\bRX\s*(\d{3,4})\s*(XTX|XT|GRE)?/i)
    if (m) {
      const key = m[1]! + (m[2] ? ' ' + m[2].toLowerCase() : '')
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
      const key = (m[1]! + m[2]).toLowerCase()
      out.gpu = 'Intel Arc ' + m[1]!.toUpperCase() + m[2]
      if (ARC[key] != null) out.vram = ARC[key]
    } else {
      out.gpu = 'Intel integrada'
      out.vram = 0
      out.note = 'Se o seu computador também tem placa NVIDIA ou AMD, informe com --gpu e --vram.'
    }
  }
  return out
}

/** A GPU found on the system. */
export interface FoundGPU {
  name: string
  brand: string
  vram: number | null
  approx: boolean
  note: string
  gpu?: string
}

/** "NVIDIA GeForce RTX 3060, 12288" (MiB) -> [{ name, vram }] */
export function parseNvidiaSmi(text: unknown): { name: string; vram: number }[] {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.split(','))
    .filter((p) => p.length >= 2 && p[0]!.trim())
    .map((p) => ({ name: p[0]!.trim(), vram: Math.round(parseFloat(p[1]!) / 1024) }))
    .filter((g) => Number.isFinite(g.vram))
}

/** The note of a Windows card whose memory stopped at the 4 GB of AdapterRAM. */
export const WIN_4GB_NOTE = 'O Windows só informa até 4 GB. Se a sua placa tiver mais, use --vram.'

const parseJsonList = (json: unknown): unknown[] => {
  let data: unknown
  try {
    data = JSON.parse(String(json || '').trim() || 'null')
  } catch {
    return []
  }
  return Array.isArray(data) ? data : data ? [data] : []
}

/**
 * PowerShell output of the display adapter keys in the registry (DriverDesc and the 64-bit
 * HardwareInformation.qwMemorySize, in bytes) -> [{ name, vram }] in GB. Entries without a size are left out.
 */
export function parseWinRegistryVram(json: unknown): { name: string; vram: number }[] {
  return (parseJsonList(json) as Record<string, unknown>[])
    .filter((a) => a && typeof a.DriverDesc === 'string' && a.DriverDesc.trim())
    .map((a) => ({ name: String(a.DriverDesc).trim(), vram: Math.round(Number(a['HardwareInformation.qwMemorySize']) / 2 ** 30) }))
    .filter((g) => Number.isFinite(g.vram) && g.vram > 0)
}

/**
 * PowerShell output (Win32_VideoController). AdapterRAM stops at 4 GB, so it is approximate. A card that is not in the
 * table takes its memory from the registry (`registry`, from parseWinRegistryVram) when an entry has the same name.
 */
export function parseWinVideo(json: unknown, registry: readonly { name: string; vram: number }[] = []): FoundGPU[] {
  const list = parseJsonList(json) as { Name?: string; AdapterRAM?: unknown }[]
  return list
    .filter((a) => a && a.Name)
    .map((a) => {
      const name = String(a.Name).trim()
      const p = parseGPU(a.Name)
      const gb = Number(a.AdapterRAM) > 0 ? Number(a.AdapterRAM) / 2 ** 30 : null
      const fromRegistry = registry.find((r) => r.name.toLowerCase() === name.toLowerCase())?.vram
      let vram = p.vram
      if (vram == null && fromRegistry) return { name, brand: p.brand, vram: fromRegistry, approx: true, note: p.note || '' }
      if (vram == null && gb != null) vram = gb >= 3.9 ? 4 : Math.round(gb)
      return { name, brand: p.brand, vram, approx: true, note: p.note || (gb != null && gb >= 3.9 && p.vram == null ? WIN_4GB_NOTE : '') }
    })
}

export function parseLspci(text: unknown): string[] {
  const out: string[] = []
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/(?:VGA compatible controller|3D controller|Display controller)[^:]*:\s*(.+)$/i)
    if (m) out.push(m[1]!.trim())
  }
  return out
}

const sizeGB = (s: unknown): number | null => {
  const m = String(s || '').match(/([\d.,]+)\s*(GB|MB)/i)
  if (!m) return null
  const n = parseFloat(m[1]!.replace(',', '.'))
  return m[2]!.toUpperCase() === 'MB' ? Math.round(n / 1024) : Math.round(n)
}

/** Output of "system_profiler SPDisplaysDataType -json" on the Mac. */
export function parseMacDisplays(json: unknown): FoundGPU[] {
  let data: { SPDisplaysDataType?: Record<string, unknown>[] }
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

/** Picks the main GPU: NVIDIA first, then the one with the most memory. */
export function pickBest<T extends { brand: string; vram: number | null }>(list: T[]): T | null {
  const score = (g: T) => (!g.brand ? -1 : (g.brand === 'nvidia' ? 1000 : g.brand === 'apple' ? 500 : 0) + (g.vram || 0))
  const ok = list.filter((g) => g.brand)
  return ok.length ? ok.sort((a, b) => score(b) - score(a))[0]! : null
}

const GPU_WORDS: Record<string, string> = { nvidia: 'nvidia', geforce: 'nvidia', rtx: 'nvidia', amd: 'amd', radeon: 'amd', intel: 'intel', apple: 'apple', mac: 'apple', none: 'none', nenhuma: 'none', sem: 'none', nao: 'none', integrada: 'none' }

export interface Overrides {
  gpu?: string | boolean | null
  vram?: string | number | boolean | null
  ram?: string | number | boolean | null
}

/** Applies what the user provided with --gpu, --vram and --ram. */
export function applyOverrides<T extends PC>(pc: T, { gpu, vram, ram }: Overrides = {}, lang: CoreLang = 'pt'): T {
  const tx = textsIn(lang)
  const out = { ...pc }
  if (gpu != null && gpu !== true) {
    const b = GPU_WORDS[String(gpu).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')]
    if (!b) throw inputError(tx(`Placa desconhecida: "${String(gpu)}". Use nvidia, amd, intel, apple ou none.`, `Unknown graphics card: "${String(gpu)}". Use nvidia, amd, intel, apple or none.`))
    if (b !== out.brand) Object.assign(out, { name: '', vram: null, approx: false, note: '' })
    out.brand = b
    out.source = 'informado'
    if (b === 'none') out.vram = 0
  }
  const num = (v: unknown, flag: string) => {
    const n = Number(String(v).replace(',', '.'))
    if (v === true || !Number.isFinite(n) || n < 0 || n > 1024) throw inputError(tx(`${flag} precisa de um número em GB, por exemplo ${flag} 8`, `${flag} needs a number in GB, for example ${flag} 8`))
    return n
  }
  if (vram != null) Object.assign(out, { vram: num(vram, '--vram'), approx: false })
  if (ram != null) out.ram = num(ram, '--ram')
  return out
}

export const pcKnown = (pc: { brand?: string; vram?: number | null } | null | undefined): boolean => !!(pc && pc.brand) && (pc.vram != null || pc.brand === 'apple')

/** Why an item gets its verdict. Each app turns the code into its own text (Portuguese here, translation keys on the site). */
export type VerdictCode = 'mobile' | 'os' | 'osWsl' | 'addon' | 'any' | 'cfg' | 'macRam' | 'cpuFast' | 'cpu' | 'brand' | 'min' | 'minMac' | 'lim' | 'ram' | 'ok'

/** What the verdict reads of an item. */
export interface VerdictItem {
  name?: string
  env: readonly string[]
  os?: Partial<Record<OS, number | boolean>>
  note?: string
  req?: { from?: string; v?: number; r?: number; ram?: number; gpu?: string; cpu?: number | boolean; cpuFast?: number | boolean }
}

/** The computer as the verdict reads it. `mobile` (a phone) only comes from the site. */
export type VerdictPC = Omit<Partial<PC>, 'os'> & { os?: OS | 'mobile' }

export interface VerdictReason<I extends VerdictItem = VerdictItem> {
  k: Verdict['k']
  code: VerdictCode
  /**
   * For the texts: `os` the system without a version; `v` the minimum video memory (1 GB when the item has none);
   * `r` and `ram` the recommended video memory and RAM (0 when missing); `nvidia` the item asks for an NVIDIA card;
   * `ramUnknown` the RAM is not known.
   */
  params: { os?: OS; v?: number; r?: number; ram?: number; nvidia?: boolean; ramUnknown?: boolean }
  /** The items whose verdict this one inherits through `req.from`, the nearest first. */
  from: I[]
}

/** Says whether the item runs well on the computer, and why. The one rule of the terminal, the MCP connector and the site. */
export function verdictCode<I extends VerdictItem>(m: I, pc: VerdictPC | null | undefined, byId?: (id: string) => I | undefined): VerdictReason<I> {
  const r = m.req || {}
  const base = r.from ? byId?.(r.from) : undefined
  if (base) {
    const v = verdictCode(base, pc, byId)
    return { ...v, from: [base, ...v.from] }
  }
  const reason = (k: Verdict['k'], code: VerdictCode, params: VerdictReason['params'] = {}): VerdictReason<I> => ({ k, code, params, from: [] })
  const os = pc?.os
  // a phone does not run programs: only the setup is built there
  if (os === 'mobile' && m.env.includes('app')) return reason('none', 'mobile')
  if (os && os !== 'mobile' && m.os && !m.os[os]) return reason('no', os === 'win' && /WSL/.test(String(m.note || '')) ? 'osWsl' : 'os', { os })
  if (!m.env.includes('app')) return reason('addon', 'addon')
  if (!r.v && !r.r) return reason('ok', 'any')
  if (!pc || !pcKnown(pc)) return reason('none', 'cfg', { r: r.r || 0, ram: r.ram || 0, nvidia: r.gpu === 'nvidia' })
  const b = pc.brand
  const ram = pc.ram == null ? null : +pc.ram
  if (b === 'apple' && ram === null) return reason('none', 'macRam')
  const v = b === 'apple' ? Math.floor(ram! * 0.65) : Number(pc.vram)
  const okBrand = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
  const onCpu = r.cpuFast ? reason('ok', 'cpuFast') : reason('slow', 'cpu')
  if (!okBrand) return r.cpu ? onCpu : reason('no', 'brand', { nvidia: r.gpu === 'nvidia' })
  if (v < (r.v || 1)) return r.cpu ? onCpu : reason('no', b === 'apple' ? 'minMac' : 'min', { v: r.v || 1 })
  if (v < (r.r || 0)) return reason('slow', 'lim', { r: r.r || 0 })
  if (ram !== null && ram < (r.ram || 0)) return reason('slow', 'ram', { ram: r.ram || 0 })
  return reason('ok', 'ok', { ramUnknown: ram === null })
}

/** The Portuguese texts of the terminal and the MCP connector, by code. */
const VERDICT_TEXTS: Record<VerdictCode, (p: VerdictReason['params']) => [string, string]> = {
  mobile: () => ['Abra no computador', 'Os programas rodam no PC.'],
  os: (p) => ['Sem versão para ' + OS_NAMES[p.os!], 'Este projeto não roda em ' + OS_NAMES[p.os!] + '.'],
  osWsl: (p) => ['Sem versão para ' + OS_NAMES[p.os!], 'Este projeto não roda em ' + OS_NAMES[p.os!] + ', só pelo WSL.'],
  addon: () => ['Funciona em qualquer PC', 'Quem faz o trabalho pesado é o Claude.'],
  any: () => ['Roda em qualquer PC', 'Não depende da placa de vídeo.'],
  cfg: (p) => ['Configure seu PC para saber', 'Ideal: placa com ' + p.r + ' GB' + (p.nvidia ? ' NVIDIA' : '') + ' e ' + p.ram + ' GB de RAM.'],
  macRam: () => ['Informe a memória do Mac', 'No Mac, a placa usa a memória do sistema.'],
  cpuFast: () => ['Roda bem até sem placa', 'É leve e usa o processador.'],
  cpu: () => ['Roda, mas devagar', 'Vai usar o processador. Serve para testar e para trechos curtos.'],
  brand: (p) => ['Não roda bem no seu PC', p.nvidia ? 'Precisa de placa NVIDIA.' : 'Precisa de placa NVIDIA ou Mac com chip Apple.'],
  min: (p) => ['Não roda no seu PC', 'Pede pelo menos ' + p.v + ' GB de placa.'],
  minMac: (p) => ['Não roda no seu PC', 'Pede pelo menos ' + p.v + ' GB de placa (no Mac, a memória é dividida com o sistema).'],
  lim: (p) => ['Roda, mas no limite', 'Funciona em modo econômico. O ideal são ' + p.r + ' GB de placa.'],
  ram: (p) => ['Roda, mas a RAM é pouca', 'O ideal são ' + p.ram + ' GB de RAM.'],
  ok: (p) => ['Roda bem no seu PC', 'Sua máquina atende ao recomendado.' + (p.ramUnknown ? ' Informe a RAM para conferir tudo.' : '')],
}

const VERDICT_TEXTS_EN: typeof VERDICT_TEXTS = {
  mobile: () => ['Open it on a computer', 'The programs run on the PC.'],
  os: (p) => ['No version for ' + OS_NAMES[p.os!], 'This project does not run on ' + OS_NAMES[p.os!] + '.'],
  osWsl: (p) => ['No version for ' + OS_NAMES[p.os!], 'This project does not run on ' + OS_NAMES[p.os!] + ', only through WSL.'],
  addon: () => ['Works on any PC', 'Claude does the heavy work.'],
  any: () => ['Runs on any PC', 'It does not depend on the graphics card.'],
  cfg: (p) => ['Set up your PC to find out', 'Ideal: a ' + p.r + ' GB' + (p.nvidia ? ' NVIDIA' : '') + ' card and ' + p.ram + ' GB of RAM.'],
  macRam: () => ["Tell the Mac's memory", 'On a Mac, the graphics card uses the system memory.'],
  cpuFast: () => ['Runs well even without a graphics card', 'It is light and uses the processor.'],
  cpu: () => ['Runs, but slowly', 'It will use the processor. Good for testing and for short pieces.'],
  brand: (p) => ['Does not run well on your PC', p.nvidia ? 'Needs an NVIDIA card.' : 'Needs an NVIDIA card or a Mac with an Apple chip.'],
  min: (p) => ['Does not run on your PC', 'Needs at least ' + p.v + ' GB of graphics memory.'],
  minMac: (p) => ['Does not run on your PC', 'Needs at least ' + p.v + ' GB of graphics memory (on a Mac, the memory is shared with the system).'],
  lim: (p) => ['Runs, but at the limit', 'It works in a low-memory mode. The ideal is ' + p.r + ' GB of graphics memory.'],
  ram: (p) => ['Runs, but RAM is low', 'The ideal is ' + p.ram + ' GB of RAM.'],
  ok: (p) => ['Runs well on your PC', 'Your machine meets the recommended setup.' + (p.ramUnknown ? ' Tell the RAM to check everything.' : '')],
}

/** Says whether the item runs well on the computer, with the texts of the terminal and the MCP connector. */
export function verdict(m: Pick<CatalogItem, 'req' | 'os' | 'env' | 'note'>, pc: VerdictPC | null | undefined, byId?: Record<string, CatalogItem>, lang: CoreLang = 'pt'): Verdict {
  const T = textsIn(lang)
  const v = verdictCode<VerdictItem>(m, pc, byId ? (id) => byId[id] : undefined)
  const [t, d] = (lang === 'en' ? VERDICT_TEXTS_EN : VERDICT_TEXTS)[v.code](v.params)
  return { k: v.k, t, d: v.from.map((b) => T('Depende do ', 'Depends on ') + b.name + '. ').join('') + d }
}

/** {TORCH} becomes "cuda" with an NVIDIA GPU on Windows or Linux; otherwise "cpu". */
export const torchFor = (os: OS, pc: Partial<PC> | null | undefined): 'cuda' | 'cpu' =>
  (os === 'win' || os === 'linux') && pc && pc.brand === 'nvidia' ? 'cuda' : 'cpu'

/** The note of a card, written in Portuguese by `parseGPU` and `parseWinVideo`, in the chosen language. */
export function gpuNote(note: string, lang: CoreLang = 'pt'): string {
  if (lang === 'pt') return note
  const sizes = note.match(/^Existe versão de (\d+) ou (\d+) GB\. Confira\.$/)
  if (sizes) return `There are versions with ${sizes[1]} and ${sizes[2]} GB. Check yours.`
  return NOTES_EN[note] || note
}
const NOTES_EN: Record<string, string> = {
  'No Mac, a placa usa a memória do sistema.': 'On a Mac, the graphics card uses the system memory.',
  'Se o seu computador também tem placa NVIDIA ou AMD, informe com --gpu e --vram.': 'If your computer also has an NVIDIA or AMD card, tell it with --gpu and --vram.',
  [WIN_4GB_NOTE]: 'Windows only reports up to 4 GB. If your card has more, use --vram.',
}

export function describeGPU(pc: PC, lang: CoreLang = 'pt'): string {
  const T = textsIn(lang)
  if (!pc.brand) return T('não identificada', 'not identified')
  if (pc.brand === 'none') return T('sem placa de vídeo', 'no graphics card')
  if (pc.brand === 'apple') {
    const usable = pc.ram ? T(` · uns ${Math.floor(pc.ram * 0.65)} GB da memória ficam para a IA`, ` · about ${Math.floor(pc.ram * 0.65)} GB of the memory is available to the AI`) : ''
    return (pc.name && pc.name !== 'Chip Apple' ? pc.name : T('Chip Apple', 'Apple chip')) + usable
  }
  const name = pc.name || (lang === 'en' ? BRAND_NAMES_EN : BRAND_NAMES)[pc.brand]
  if (pc.vram == null) return name + T(' · memória da placa desconhecida', ' · card memory unknown')
  if (pc.vram === 0) return name + T(' · sem memória de vídeo própria', ' · no video memory of its own')
  return `${name} · ${pc.vram} GB${pc.approx ? T(' (estimado)', ' (estimated)') : ''}`
}
