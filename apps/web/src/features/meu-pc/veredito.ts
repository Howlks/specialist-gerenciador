// Diz se um item roda no computador da pessoa: ok, lento, não roda, falta configurar ou complemento do Claude.
import { itemPorId, type Item } from '@/lib/catalogo'
import type { PC } from '@/lib/estado'
import type { Tradutor } from '@/lib/i18n/traduzir'
import { pcConhecido } from './pc'

export type NivelVeredito = 'ok' | 'slow' | 'no' | 'none' | 'addon'

export interface Veredito {
  k: NivelVeredito
  t: string
  d: string
}

export const COR_VEREDITO: Record<NivelVeredito, string> = {
  ok: 'var(--ok)',
  slow: 'var(--slow)',
  no: 'var(--no)',
  none: 'var(--faint)',
  addon: 'var(--muted)',
}

function placa(m: Item, p: PC, T: Tradutor): Veredito {
  const r = m.req
  const b = p.brand
  const ram = p.ram === '' ? null : Number(p.ram)
  if (b === 'apple' && ram === null) return { k: 'none', t: T.t('vd.macRamT'), d: T.t('vd.macRamD') }
  const v = b === 'apple' ? Math.floor((ram || 0) * 0.65) : Number(p.vram)
  const marcaOk = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
  const cpu: Veredito = r.cpuFast ? { k: 'ok', t: T.t('vd.cpuFastT'), d: T.t('vd.cpuFastD') } : { k: 'slow', t: T.t('vd.cpuT'), d: T.t('vd.cpuD') }
  if (!marcaOk) return r.cpu ? cpu : { k: 'no', t: T.t('vd.brandT'), d: T.t(r.gpu === 'nvidia' ? 'vd.needNv' : 'vd.needNvMac') }
  if (v < (r.v || 1)) return r.cpu ? cpu : { k: 'no', t: T.t('vd.noT'), d: T.t(b === 'apple' ? 'vd.minMac' : 'vd.min', { v: r.v || 1 }) }
  if (v < (r.r || 0)) return { k: 'slow', t: T.t('vd.limT'), d: T.t('vd.limD', { r: r.r || 0 }) }
  if (ram !== null && ram < (r.ram || 0)) return { k: 'slow', t: T.t('vd.ramT'), d: T.t('vd.ramD', { ram: r.ram || 0 }) }
  return { k: 'ok', t: T.t('vd.okT'), d: T.t('vd.okD') + (ram === null ? ' ' + T.t('vd.okRam') : '') }
}

export function veredito(m: Item, p: PC, T: Tradutor): Veredito {
  const r = m.req || {}
  const base = r.from ? itemPorId(r.from) : undefined
  if (base) {
    const v = veredito(base, p, T)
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
  if (!pcConhecido(p)) {
    return { k: 'none', t: T.t('vd.cfgT'), d: T.t('vd.cfgD', { r: r.r || 0, nv: r.gpu === 'nvidia' ? ' NVIDIA' : '', ram: r.ram || 0 }) }
  }
  return placa(m, p, T)
}

/** Resumo de um pack: o pior caso entre os itens (complemento do Claude conta como ok). */
export function vereditoPack(niveis: NivelVeredito[]): Exclude<NivelVeredito, 'addon'> {
  const ks = niveis.map((k) => (k === 'addon' ? 'ok' : k))
  return ks.includes('no') ? 'no' : ks.includes('none') ? 'none' : ks.includes('slow') ? 'slow' : 'ok'
}
