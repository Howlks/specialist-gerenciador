// Links que abrem o app (specialist-agent://) e os downloads publicados no config.
import { SISTEMAS, type SistemaOperacional } from '@/lib/catalogo'
import { codigoDoSetup } from '@/lib/codigos'

export const linkInstalar = (ids: readonly string[]) => 'specialist-agent://install?ids=' + ids.map(encodeURIComponent).join(',')
export const linkSetup = (ids: readonly string[], prefixo = 'SA') => 'specialist-agent://setup/' + encodeURIComponent(codigoDoSetup(ids, prefixo))

export type Downloads = Partial<Record<SistemaOperacional, string>>

export const urlDownload = (d: Downloads, os: SistemaOperacional) => {
  const u = d[os]
  return typeof u === 'string' && /^https:\/\//.test(u) ? u : ''
}
export const temDownload = (d: Downloads) => SISTEMAS.some((os) => !!urlDownload(d, os))
export const EXTENSAO: Record<SistemaOperacional, string> = { win: '.exe', mac: '.dmg', linux: 'AppImage' }
