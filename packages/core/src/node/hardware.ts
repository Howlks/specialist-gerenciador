// Detects the GPU and the memory of the computer (Node only: terminal and app).
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statfsSync } from 'node:fs'
import { totalmem } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { currentOS, parseGPU, parseLspci, parseMacDisplays, parseNvidiaSmi, parseWinRegistryVram, parseWinVideo, pickBest, WIN_4GB_NOTE, type FoundGPU } from '../hardware.ts'
import type { OS, PC } from '../types.ts'

export interface RunResult {
  status: number | null
  stdout: string
}

export type Runner = (file: string, args: string[], timeout?: number) => RunResult

export interface LinuxSys {
  pciGPUs(): FoundGPU[]
  amdVram(): number | null
}

/** The detected computer, with where the information came from. */
export interface DetectedPC extends PC {
  os: OS
  name: string
  source: string
  approx: boolean
  note: string
}

export function capture(file: string, args: string[], timeout = 15000): RunResult {
  try {
    const r = spawnSync(file, args, { encoding: 'utf8', timeout, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    return { status: r.status, stdout: r.stdout || '' }
  } catch {
    return { status: null, stdout: '' }
  }
}

// The display adapter class in the registry: HardwareInformation.qwMemorySize has the memory in 64 bits.
const WIN_REGISTRY_VRAM =
  "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | Select-Object DriverDesc,'HardwareInformation.qwMemorySize' | ConvertTo-Json"

const VENDORS: Record<string, string> = { '0x10de': 'nvidia', '0x1002': 'amd', '0x8086': 'intel' }

export const linuxSys: LinuxSys = {
  // Without lspci: reads the vendor straight from /sys.
  pciGPUs() {
    const root = '/sys/bus/pci/devices'
    const out: FoundGPU[] = []
    try {
      for (const dev of readdirSync(root)) {
        const cls = readFileSync(join(root, dev, 'class'), 'utf8').trim()
        if (!/^0x03(00|02|80)/.test(cls)) continue
        const brand = VENDORS[readFileSync(join(root, dev, 'vendor'), 'utf8').trim()]
        if (brand) out.push({ name: '', brand, vram: brand === 'intel' ? 0 : null, approx: true, note: '' })
      }
    } catch {
      // no /sys (container): goes on without a GPU
    }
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
    } catch {
      // no /sys/class/drm
    }
    return null
  },
}

function nvidiaSmi(run: Runner, os: OS) {
  const args = ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']
  let r = run('nvidia-smi', args)
  const legacy = 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'
  if (r.status !== 0 && os === 'win' && existsSync(legacy)) r = run(legacy, args)
  if (r.status !== 0) return null
  const gpus = parseNvidiaSmi(r.stdout).sort((a, b) => b.vram - a.vram)
  return gpus[0] || null
}

/** Reads the space of a disk (`statfsSync`; swapped in the tests). */
export type DiskReader = (folder: string) => { bavail: number | bigint; bsize: number | bigint }

/**
 * Free GB on the disk where the folder is (the base folder: that is where the installs go). A folder that does not exist yet measures the
 * first one above it that exists. null = could not read.
 */
export function freeDiskGB(folder: string, readDisk: DiskReader = statfsSync): number | null {
  let p = resolve(folder)
  while (!existsSync(p)) {
    const above = dirname(p)
    if (above === p) return null
    p = above
  }
  try {
    const st = readDisk(p)
    return Math.floor((Number(st.bavail) * Number(st.bsize)) / 2 ** 30)
  } catch {
    return null
  }
}

export interface DetectOptions {
  os?: OS
  run?: Runner
  mem?: number
  arch?: string
  sys?: LinuxSys
}

/** Detects the computer. "run" and "sys" can be swapped in the tests. */
export function detectHardware({ os = currentOS(process.platform), run = capture, mem = totalmem(), arch = process.arch, sys = linuxSys }: DetectOptions = {}): DetectedPC {
  const pc: DetectedPC = { os, brand: '', vram: null, ram: Math.round(mem / 2 ** 30), name: '', source: '', approx: false, note: '' }
  if (os === 'win' || os === 'linux') {
    const g = nvidiaSmi(run, os)
    if (g) return { ...pc, brand: 'nvidia', vram: g.vram, name: g.name, source: 'nvidia-smi' }
  }
  if (os === 'win') {
    const r = run('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json'])
    let cards = r.status === 0 ? parseWinVideo(r.stdout) : []
    // AdapterRAM stops at 4 GB: only then it reads the real size from the registry (read only), matched by the card name.
    if (cards.some((c) => c.note === WIN_4GB_NOTE)) {
      const reg = run('powershell', ['-NoProfile', '-NonInteractive', '-Command', WIN_REGISTRY_VRAM])
      if (reg.status === 0) cards = parseWinVideo(r.stdout, parseWinRegistryVram(reg.stdout))
    }
    const best = pickBest(cards)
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
  let list: FoundGPU[] = r.status === 0 ? parseLspci(r.stdout).map((name) => ({ name, approx: true, ...parseGPU(name) })) : []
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
