// Same rule as the site and the CLI: what runs well on the PC of this user.
import type { CatalogItem } from '../../../shared/catalog'
import type { PC } from '../../../shared/types'
import type { Translate } from '../i18n'

export type VerdictKind = 'ok' | 'slow' | 'no' | 'none' | 'addon'
export interface Verdict {
  k: VerdictKind
  t: string
}

export function verdict(m: CatalogItem, pc: PC | null, byId: Record<string, CatalogItem>, t: Translate): Verdict {
  const r = m.req || {}
  const base = r.from ? byId[r.from] : undefined
  if (base) return verdict(base, pc, byId, t)
  if (pc && pc.os && m.os && !m.os[pc.os]) return { k: 'no', t: t('v.noOs') }
  if (!m.env.includes('app')) return { k: 'addon', t: t('v.addon') }
  if (!r.v && !r.r) return { k: 'ok', t: t('v.any') }
  if (!pc || !pc.brand || (pc.vram == null && pc.brand !== 'apple')) return { k: 'none', t: t('v.unknown') }
  const b = pc.brand
  const ram = pc.ram == null ? null : +pc.ram
  const v = b === 'apple' ? Math.floor((ram || 0) * 0.65) : Number(pc.vram)
  const okBrand = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
  const cpu: Verdict = r.cpuFast ? { k: 'ok', t: t('v.cpuFast') } : { k: 'slow', t: t('v.cpuSlow') }
  if (!okBrand) return r.cpu ? cpu : { k: 'no', t: r.gpu === 'nvidia' ? t('v.needNvidia') : t('v.needGpu') }
  if (v < (r.v || 1)) return r.cpu ? cpu : { k: 'no', t: t('v.minVram', r.v) }
  if (v < (r.r ?? 0)) return { k: 'slow', t: t('v.limit', r.r) }
  if (ram !== null && ram < (r.ram ?? 0)) return { k: 'slow', t: t('v.ram', r.ram) }
  return { k: 'ok', t: t('v.ok') }
}
