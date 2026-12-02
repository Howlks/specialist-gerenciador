// Says whether an item runs on the user's computer: ok, slow, does not run, needs setup or Claude add-on.
import { itemById, type Item } from '@/lib/catalog'
import type { PC } from '@/lib/state'
import type { Translator } from '@/lib/i18n/translate'
import { pcIsKnown } from './pc'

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

function gpu(m: Item, p: PC, T: Translator): Verdict {
  const r = m.req
  const b = p.brand
  const ram = p.ram === '' ? null : Number(p.ram)
  if (b === 'apple' && ram === null) return { k: 'none', t: T.t('vd.macRamT'), d: T.t('vd.macRamD') }
  const v = b === 'apple' ? Math.floor((ram || 0) * 0.65) : Number(p.vram)
  const brandOk = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
  const cpu: Verdict = r.cpuFast ? { k: 'ok', t: T.t('vd.cpuFastT'), d: T.t('vd.cpuFastD') } : { k: 'slow', t: T.t('vd.cpuT'), d: T.t('vd.cpuD') }
  if (!brandOk) return r.cpu ? cpu : { k: 'no', t: T.t('vd.brandT'), d: T.t(r.gpu === 'nvidia' ? 'vd.needNv' : 'vd.needNvMac') }
  if (v < (r.v || 1)) return r.cpu ? cpu : { k: 'no', t: T.t('vd.noT'), d: T.t(b === 'apple' ? 'vd.minMac' : 'vd.min', { v: r.v || 1 }) }
  if (v < (r.r || 0)) return { k: 'slow', t: T.t('vd.limT'), d: T.t('vd.limD', { r: r.r || 0 }) }
  if (ram !== null && ram < (r.ram || 0)) return { k: 'slow', t: T.t('vd.ramT'), d: T.t('vd.ramD', { ram: r.ram || 0 }) }
  return { k: 'ok', t: T.t('vd.okT'), d: T.t('vd.okD') + (ram === null ? ' ' + T.t('vd.okRam') : '') }
}

export function verdict(m: Item, p: PC, T: Translator): Verdict {
  const r = m.req || {}
  const base = r.from ? itemById(r.from) : undefined
  if (base) {
    const v = verdict(base, p, T)
    return { k: v.k, t: v.t, d: T.t('vd.from', { x: T.nome(base) }) + ' ' + v.d }
  }
  const os = p.os
  if (m.env.includes('app') && os === 'mobile') return { k: 'none', t: T.t('vd.pcT'), d: T.t('vd.pcD') }
  if (os && os !== 'mobile' && !m.os[os]) {
    const wsl = os === 'win' && /WSL/.test(m.note || '')
    return { k: 'no', t: T.t('vd.osT', { os: T.osN(os) }), d: T.t(wsl ? 'vd.osWsl' : 'vd.osD', { os: T.osN(os) }) }
  }
  if (!m.env.includes('app')) return { k: 'addon', t: T.t('vd.addonT'), d: T.t('vd.addonD') }
  if (!r.v && !r.r) return { k: 'ok', t: T.t('vd.anyT'), d: T.t('vd.anyD') }
  if (!pcIsKnown(p)) {
    return { k: 'none', t: T.t('vd.cfgT'), d: T.t('vd.cfgD', { r: r.r || 0, nv: r.gpu === 'nvidia' ? ' NVIDIA' : '', ram: r.ram || 0 }) }
  }
  return gpu(m, p, T)
}

/** Summary of a pack: the worst case among the items (a Claude add-on counts as ok). */
export function packVerdict(levels: VerdictLevel[]): Exclude<VerdictLevel, 'addon'> {
  const ks = levels.map((k) => (k === 'addon' ? 'ok' : k))
  return ks.includes('no') ? 'no' : ks.includes('none') ? 'none' : ks.includes('slow') ? 'slow' : 'ok'
}
