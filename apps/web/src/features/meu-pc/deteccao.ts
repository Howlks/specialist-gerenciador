// Detecção automática no navegador: sistema, placa de vídeo (WebGL) e memória (quando o navegador conta).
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
    // o navegador arredonda para no máximo 8: só vale quando é menos que isso
    if (dm && dm < 8) ram = String(Math.max(1, Math.round(dm)))
  } catch {
    // sem a informação
  }
  return { os, ...placa, ram }
}
