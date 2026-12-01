// Description of the user's computer, short (at the top) and long (on the cards and in the window).
import type { PC } from '@/lib/state'
import { hasKey } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'

export const pcIsKnown = (p: PC) => !!p.brand && (p.vram !== '' || p.brand === 'apple')

export function gpuLabel(p: Pick<PC, 'gpu' | 'lap' | 'brand' | 'vram'>, short: boolean, T: Translator): string {
  if (p.gpu) return p.gpu + (p.lap ? ` (${T.t('pc.laptop')})` : '')
  const b = p.brand
  if (!b || !hasKey(`pc.b.${b}`)) return ''
  if ((b === 'amd' || b === 'intel') && p.vram === '0') return T.t(`pc.int.${b}` as 'pc.int.amd')
  return T.t((short ? `pc.b.${b}` : `pc.bl.${b}`) as 'pc.b.nvidia')
}

export function shortPc(p: PC, T: Translator): string {
  if (p.os === 'mobile') return T.t('pc.mobile')
  const g = gpuLabel(p, true, T)
  if (g) return g + (p.vram && p.vram !== '0' ? ` · ${p.vram} GB` : '')
  return T.t('pc.setup')
}

export function longPc(p: PC, T: Translator): string {
  if (!pcIsKnown(p)) return T.t('pc.tell')
  const parts = [gpuLabel(p, false, T)]
  if (p.brand !== 'apple' && p.vram !== '') parts.push(p.vram === '0' ? T.t('pc.noVram') : T.t('pc.vramGB', { n: p.vram }))
  parts.push(p.ram ? T.t('pc.ramGB', { n: p.ram }) : T.t('pc.noRam'))
  if (p.os && hasKey(`os.${p.os}`)) parts.push(T.osN(p.os))
  return parts.filter(Boolean).join(' · ')
}

export function noteText(n: PC['note'], T: Translator): string {
  if (!n) return ''
  return hasKey(n.k) ? T.t(n.k, n.v) : ''
}
