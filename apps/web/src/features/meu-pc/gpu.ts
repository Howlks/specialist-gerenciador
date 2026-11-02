// Reconhece a placa de vídeo pelo nome que o navegador informa (WebGL) e estima a memória de vídeo.
import type { MarcaGPU, NotaPC, SistemaPC } from '@/lib/estado'

const NV: Record<string, number> = { '1050': 2, '1050 ti': 4, '1060': 6, '1070': 8, '1070 ti': 8, '1080': 8, '1080 ti': 11, '1630': 4, '1650': 4, '1650 super': 4, '1660': 6, '1660 super': 6, '1660 ti': 6, '2060': 6, '2060 super': 8, '2070': 8, '2070 super': 8, '2080': 8, '2080 super': 8, '2080 ti': 11, '3050': 8, '3060': 12, '3060 ti': 8, '3070': 8, '3070 ti': 8, '3080': 10, '3080 ti': 12, '3090': 24, '3090 ti': 24, '4060': 8, '4060 ti': 8, '4070': 12, '4070 super': 12, '4070 ti': 12, '4070 ti super': 16, '4080': 16, '4080 super': 16, '4090': 24, '5050': 8, '5060': 8, '5060 ti': 16, '5070': 12, '5070 ti': 16, '5080': 16, '5090': 32 }
// versões de notebook
const NVL: Record<string, number> = { '1650': 4, '1660 ti': 6, '2050': 4, '2060': 6, '2070': 8, '2080': 8, '3050': 4, '3050 ti': 4, '3060': 6, '3070': 8, '3070 ti': 8, '3080': 8, '3080 ti': 16, '4050': 6, '4060': 8, '4070': 8, '4080': 12, '4090': 16, '5050': 8, '5060': 8, '5070': 8, '5070 ti': 12, '5080': 16, '5090': 24 }
// modelos vendidos com mais de uma memória
const NV_VAR: Record<string, [number, number]> = { '1060': [3, 6], '2060': [6, 12], '3050': [6, 8], '3060': [8, 12], '3080': [10, 12], '4060 ti': [8, 16], '5060 ti': [8, 16] }
const AMD: Record<string, number> = { '570': 4, '580': 8, '590': 8, '5500 xt': 8, '5600 xt': 6, '5700': 8, '5700 xt': 8, '6400': 4, '6500 xt': 4, '6600': 8, '6600 xt': 8, '6650 xt': 8, '6700': 10, '6700 xt': 12, '6750 xt': 12, '6800': 16, '6800 xt': 16, '6900 xt': 16, '6950 xt': 16, '7600': 8, '7600 xt': 16, '7700 xt': 12, '7800 xt': 16, '7900 gre': 16, '7900 xt': 20, '7900 xtx': 24, '9060 xt': 16, '9070': 16, '9070 xt': 16 }
const ARC: Record<string, number> = { a310: 4, a380: 6, a580: 8, a750: 8, a770: 16, b570: 10, b580: 12 }

export interface PlacaDetectada {
  brand: MarcaGPU
  vram: string
  gpu: string
  lap: 0 | 1
  note: NotaPC | ''
}

function nvidia(s: string, notebook: boolean): PlacaDetectada {
  const out: PlacaDetectada = { brand: 'nvidia', vram: '', gpu: 'NVIDIA', lap: 0, note: '' }
  const m = s.match(/\b(RTX|GTX)\s*(\d{3,4})(\s*Ti)?(\s*SUPER)?/i)
  if (!m) return out
  const chave = m[2] + (m[3] ? ' ti' : '') + (m[4] ? ' super' : '')
  out.gpu = m[1].toUpperCase() + ' ' + m[2] + (m[3] ? ' Ti' : '') + (m[4] ? ' Super' : '')
  out.lap = notebook ? 1 : 0
  const v = (notebook ? NVL[chave] : undefined) ?? NV[chave]
  if (v != null) out.vram = String(v)
  const variantes = NV_VAR[chave]
  if (!notebook && variantes) out.note = { k: 'pc.noteVar', v: { a: variantes[0], b: variantes[1] } }
  return out
}

function amd(s: string): PlacaDetectada {
  const out: PlacaDetectada = { brand: 'amd', vram: '0', gpu: '', lap: 0, note: '' }
  const m = s.match(/\bRX\s*(\d{3,4})\s*(XTX|XT|GRE)?/i)
  if (!m) return out
  const chave = m[1] + (m[2] ? ' ' + m[2].toLowerCase() : '')
  out.gpu = 'Radeon RX ' + m[1] + (m[2] ? ' ' + m[2].toUpperCase() : '')
  out.vram = AMD[chave] != null ? String(AMD[chave]) : ''
  return out
}

function intel(s: string): PlacaDetectada {
  const m = s.match(/\bArc\s*(A|B)\s*(\d{3})/i)
  if (!m) return { brand: 'intel', vram: '0', gpu: '', lap: 0, note: { k: 'pc.noteIntel' } }
  const chave = (m[1] + m[2]).toLowerCase()
  return { brand: 'intel', vram: ARC[chave] != null ? String(ARC[chave]) : '', gpu: 'Intel Arc ' + m[1].toUpperCase() + m[2], lap: 0, note: '' }
}

export function parseGPU(bruto: string): PlacaDetectada {
  const s = String(bruto || '').replace(/\((R|TM|C)\)/gi, ' ')
  if (!s) return { brand: '', vram: '', gpu: '', lap: 0, note: '' }
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(s)) return nvidia(s, /laptop|mobile|max-q/i.test(s))
  if (/apple|\bM[1-5]\b/.test(s) && !/intel|radeon/i.test(s)) return { brand: 'apple', vram: '', gpu: '', lap: 0, note: { k: 'pc.noteApple' } }
  if (/radeon|\bamd\b|\bati\b/i.test(s)) return amd(s)
  if (/intel/i.test(s)) return intel(s)
  return { brand: '', vram: '', gpu: '', lap: 0, note: '' }
}

export function detectOS(ua: string): SistemaPC {
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return 'mobile'
  if (/Windows/i.test(ua)) return 'win'
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac'
  if (/Linux|X11|CrOS/i.test(ua)) return 'linux'
  return ''
}
