// Recognizes the GPU by the name the browser reports (WebGL) and estimates the video memory.
// The memory tables are the core's (GPU_TABLES); here the result takes the site's shape (text fields and translated notes).
import { APPLE_CHIP, GPU_TABLES } from '@specialist-agent/core/hardware'
import type { GpuBrand, PCNote, PCSystem } from '@/lib/state'

const { NV, NVL, NV_VAR, AMD, ARC } = GPU_TABLES

export interface DetectedGpu {
  brand: GpuBrand
  vram: string
  gpu: string
  lap: 0 | 1
  note: PCNote | ''
}

function nvidia(s: string, notebook: boolean): DetectedGpu {
  const out: DetectedGpu = { brand: 'nvidia', vram: '', gpu: 'NVIDIA', lap: 0, note: '' }
  const m = s.match(/\b(RTX|GTX)\s*(\d{3,4})(\s*Ti)?(\s*SUPER)?/i)
  if (!m) return out
  const key = m[2] + (m[3] ? ' ti' : '') + (m[4] ? ' super' : '')
  out.gpu = m[1].toUpperCase() + ' ' + m[2] + (m[3] ? ' Ti' : '') + (m[4] ? ' Super' : '')
  out.lap = notebook ? 1 : 0
  const v = (notebook ? NVL[key] : undefined) ?? NV[key]
  if (v != null) out.vram = String(v)
  const variants = NV_VAR[key]
  if (!notebook && variants) out.note = { k: 'pc.noteVar', v: { a: variants[0], b: variants[1] } }
  return out
}

function amd(s: string): DetectedGpu {
  const out: DetectedGpu = { brand: 'amd', vram: '0', gpu: '', lap: 0, note: '' }
  const m = s.match(/\bRX\s*(\d{3,4})\s*(XTX|XT|GRE)?/i)
  if (!m) return out
  const key = m[1] + (m[2] ? ' ' + m[2].toLowerCase() : '')
  out.gpu = 'Radeon RX ' + m[1] + (m[2] ? ' ' + m[2].toUpperCase() : '')
  out.vram = AMD[key] != null ? String(AMD[key]) : ''
  return out
}

function intel(s: string): DetectedGpu {
  const m = s.match(/\bArc\s*(A|B)\s*(\d{3})/i)
  if (!m) return { brand: 'intel', vram: '0', gpu: '', lap: 0, note: { k: 'pc.noteIntel' } }
  const key = (m[1] + m[2]).toLowerCase()
  return { brand: 'intel', vram: ARC[key] != null ? String(ARC[key]) : '', gpu: 'Intel Arc ' + m[1].toUpperCase() + m[2], lap: 0, note: '' }
}

export function parseGPU(raw: string): DetectedGpu {
  const s = String(raw || '').replace(/\((R|TM|C)\)/gi, ' ')
  if (!s) return { brand: '', vram: '', gpu: '', lap: 0, note: '' }
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(s)) return nvidia(s, /laptop|mobile|max-q/i.test(s))
  // Only a chip name with its number ("Apple M2") counts: Safari shows "Apple GPU" on every Mac, Intel ones included,
  // so that name alone leaves the brand unknown for the user to set.
  if (APPLE_CHIP.test(s) && !/intel|radeon/i.test(s)) return { brand: 'apple', vram: '', gpu: '', lap: 0, note: { k: 'pc.noteApple' } }
  if (/radeon|\bamd\b|\bati\b/i.test(s)) return amd(s)
  if (/intel/i.test(s)) return intel(s)
  return { brand: '', vram: '', gpu: '', lap: 0, note: '' }
}

/** A phone or a tablet; phone-script.ts runs it too, before the first paint. */
export const PHONE_UA = /iPhone|iPad|iPod|Android/i

export function detectOS(ua: string): PCSystem {
  if (PHONE_UA.test(ua)) return 'mobile'
  if (/Windows/i.test(ua)) return 'win'
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac'
  if (/Linux|X11|CrOS/i.test(ua)) return 'linux'
  return ''
}
