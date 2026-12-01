// Description of the user's computer, short (at the top) and long (on the cards and in the window).
import type { PC } from '@/lib/estado'
import { temChave } from '@/lib/i18n/textos'
import type { Tradutor } from '@/lib/i18n/traduzir'

export const pcConhecido = (p: PC) => !!p.brand && (p.vram !== '' || p.brand === 'apple')

export function nomePlaca(p: Pick<PC, 'gpu' | 'lap' | 'brand' | 'vram'>, curto: boolean, T: Tradutor): string {
  if (p.gpu) return p.gpu + (p.lap ? ` (${T.t('pc.laptop')})` : '')
  const b = p.brand
  if (!b || !temChave(`pc.b.${b}`)) return ''
  if ((b === 'amd' || b === 'intel') && p.vram === '0') return T.t(`pc.int.${b}` as 'pc.int.amd')
  return T.t((curto ? `pc.b.${b}` : `pc.bl.${b}`) as 'pc.b.nvidia')
}

export function pcCurto(p: PC, T: Tradutor): string {
  if (p.os === 'mobile') return T.t('pc.mobile')
  const g = nomePlaca(p, true, T)
  if (g) return g + (p.vram && p.vram !== '0' ? ` · ${p.vram} GB` : '')
  return T.t('pc.setup')
}

export function pcLongo(p: PC, T: Tradutor): string {
  if (!pcConhecido(p)) return T.t('pc.tell')
  const partes = [nomePlaca(p, false, T)]
  if (p.brand !== 'apple' && p.vram !== '') partes.push(p.vram === '0' ? T.t('pc.noVram') : T.t('pc.vramGB', { n: p.vram }))
  partes.push(p.ram ? T.t('pc.ramGB', { n: p.ram }) : T.t('pc.noRam'))
  if (p.os && temChave(`os.${p.os}`)) partes.push(T.osN(p.os))
  return partes.filter(Boolean).join(' · ')
}

export function textoNota(n: PC['note'], T: Tradutor): string {
  if (!n) return ''
  return temChave(n.k) ? T.t(n.k, n.v) : ''
}
