// Links que abrem o app (specialist-agent://) e os downloads publicados no config.
import { SISTEMAS, type SistemaOperacional } from '@/lib/catalogo'
import { codigoDoSetup } from '@/lib/codigos'

export const linkInstalar = (ids: readonly string[]) => 'specialist-agent://install?ids=' + ids.map(encodeURIComponent).join(',')
export const linkSetup = (ids: readonly string[], prefixo = 'SA') => 'specialist-agent://setup/' + encodeURIComponent(codigoDoSetup(ids, prefixo))

/** Instaladores da Release, mais o .dmg do Mac com Intel e a página do app na Microsoft Store. */
export type Downloads = Partial<Record<SistemaOperacional | 'macIntel' | 'loja', string>>

const https = (u: unknown) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '')

/**
 * O melhor download para o sistema: no Windows, a Microsoft Store quando o app já está lá (abre sem aviso);
 * no Mac com Intel, o .dmg x64.
 */
export const urlDownload = (d: Downloads, os: SistemaOperacional, macIntel = false) => {
  if (os === 'win' && https(d.loja)) return https(d.loja)
  if (os === 'mac' && macIntel && https(d.macIntel)) return https(d.macIntel)
  return https(d[os])
}
export const pelaLoja = (d: Downloads, os: SistemaOperacional) => os === 'win' && !!https(d.loja)
export const temDownload = (d: Downloads) => SISTEMAS.some((os) => !!urlDownload(d, os))

export type Alternativa = 'loja' | 'win' | 'mac' | 'macIntel' | 'linux'

/** Os outros downloads, para o "Também:" (o .exe quando o Windows vai pela loja, o Mac do outro chip). */
export function alternativas(d: Downloads, os: SistemaOperacional, macIntel = false): { tipo: Alternativa; url: string }[] {
  const principal = urlDownload(d, os, macIntel)
  const todas: { tipo: Alternativa; url: string }[] = [
    { tipo: 'loja', url: https(d.loja) },
    { tipo: 'win', url: https(d.win) },
    { tipo: 'mac', url: https(d.mac) },
    { tipo: 'macIntel', url: https(d.macIntel) },
    { tipo: 'linux', url: https(d.linux) },
  ]
  return todas.filter((a) => a.url && a.url !== principal)
}
