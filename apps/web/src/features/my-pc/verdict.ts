// Says whether an item runs on the user's computer: ok, slow, does not run, needs setup or Claude add-on.
// The rule is the core's (verdictCode); here the PC goes into the core's shape and each code gets the site's texts.
import { verdictCode, type VerdictCode, type VerdictReason } from '@specialist-agent/core/hardware'
import { itemById, type Item } from '@/lib/catalog'
import type { PC } from '@/lib/state'
import type { Translator } from '@/lib/i18n/translate'

export type VerdictLevel = 'ok' | 'slow' | 'no' | 'none' | 'addon'

export interface Verdict {
  k: VerdictLevel
  t: string
  d: string
}

export const VERDICT_COLOR: Record<VerdictLevel, string> = {
  ok: 'var(--ok)',
  slow: 'var(--slow)',
  no: 'var(--no)',
  none: 'var(--faint)',
  addon: 'var(--muted)',
}

type Params = VerdictReason['params']

/** The site's title and text for each code of the core verdict. */
const TEXTS: Record<VerdictCode, (p: Params, T: Translator) => [string, string]> = {
  mobile: (_, T) => [T.t('vd.pcT'), T.t('vd.pcD')],
  os: (p, T) => [T.t('vd.osT', { os: T.osN(p.os!) }), T.t('vd.osD', { os: T.osN(p.os!) })],
  osWsl: (p, T) => [T.t('vd.osT', { os: T.osN(p.os!) }), T.t('vd.osWsl', { os: T.osN(p.os!) })],
  addon: (_, T) => [T.t('vd.addonT'), T.t('vd.addonD')],
  any: (_, T) => [T.t('vd.anyT'), T.t('vd.anyD')],
  cfg: (p, T) => [T.t('vd.cfgT'), T.t('vd.cfgD', { r: p.r ?? 0, nv: p.nvidia ? ' NVIDIA' : '', ram: p.ram ?? 0 })],
  macRam: (_, T) => [T.t('vd.macRamT'), T.t('vd.macRamD')],
  cpuFast: (_, T) => [T.t('vd.cpuFastT'), T.t('vd.cpuFastD')],
  cpu: (_, T) => [T.t('vd.cpuT'), T.t('vd.cpuD')],
  brand: (p, T) => [T.t('vd.brandT'), T.t(p.nvidia ? 'vd.needNv' : 'vd.needNvMac')],
  min: (p, T) => [T.t('vd.noT'), T.t('vd.min', { v: p.v ?? 1 })],
  minMac: (p, T) => [T.t('vd.noT'), T.t('vd.minMac', { v: p.v ?? 1 })],
  lim: (p, T) => [T.t('vd.limT'), T.t('vd.limD', { r: p.r ?? 0 })],
  ram: (p, T) => [T.t('vd.ramT'), T.t('vd.ramD', { ram: p.ram ?? 0 })],
  ok: (p, T) => [T.t('vd.okT'), T.t('vd.okD') + (p.ramUnknown ? ' ' + T.t('vd.okRam') : '')],
}

/** The PC of the local state in the shape the core reads: an empty field is unknown. */
export const corePC = (p: PC) => ({
  os: p.os || undefined,
  brand: p.brand,
  vram: p.vram === '' ? null : Number(p.vram),
  ram: p.ram === '' ? null : Number(p.ram),
})

export function verdict(m: Item, p: PC, T: Translator): Verdict {
  const v = verdictCode(m, corePC(p), itemById)
  const [t, d] = TEXTS[v.code](v.params, T)
  return { k: v.k, t, d: v.from.map((b) => T.t('vd.from', { x: T.name(b) }) + ' ').join('') + d }
}

/** Summary of a pack: the worst case among the items (a Claude add-on counts as ok). */
export function packVerdict(levels: VerdictLevel[]): Exclude<VerdictLevel, 'addon'> {
  const ks = levels.map((k) => (k === 'addon' ? 'ok' : k))
  return ks.includes('no') ? 'no' : ks.includes('none') ? 'none' : ks.includes('slow') ? 'slow' : 'ok'
}
