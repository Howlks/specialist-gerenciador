// Automatic detection in the browser: system, GPU (WebGL) and memory (when the browser tells).
import type { PC } from '@/lib/estado'
import { detectOS, parseGPU } from './gpu'

export function sistemaDoNavegador(): PC['os'] {
  try {
    return detectOS(navigator.userAgent || '')
  } catch {
    return ''
  }
}

function nomeDaPlaca(): string {
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl') || c.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (!gl) return ''
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '')
  } catch {
    return ''
  }
}

export function autodetectar(): Omit<PC, 'src'> {
  const os = sistemaDoNavegador()
  const placa = parseGPU(os === 'mobile' ? '' : nomeDaPlaca())
  let ram = ''
  try {
    const dm = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    // the browser rounds to at most 8: it only counts when it is less than that
    if (dm && dm < 8) ram = String(Math.max(1, Math.round(dm)))
  } catch {
    // without the information
  }
  return { os, ...placa, ram }
}
