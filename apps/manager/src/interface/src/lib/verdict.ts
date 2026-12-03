// Whether an item runs well on the PC of this user. The rule is the core's (verdictCode, packages/core/src/hardware.ts), the
// same one the terminal, the MCP connector and the site use: the window only turns each code into its own text, in its language.
import { verdictCode, type VerdictCode, type VerdictReason } from '@specialist-agent/core/hardware'
import type { CatalogItem } from '../../../shared/catalog'
import type { PC } from '../../../shared/types'
import type { Translate } from '../i18n'

export type VerdictKind = 'ok' | 'slow' | 'no' | 'none' | 'addon'
export interface Verdict {
  k: VerdictKind
  t: string
  /** The item that `req.from` points to, when the catalog has it: the drawer says "Depende do <nome>". */
  from?: CatalogItem
}

/** The window's text for each code of the core verdict. */
export const VERDICT_TEXTS: Record<VerdictCode, (t: Translate, p: VerdictReason['params']) => string> = {
  // A phone only exists on the site: the agent always reads a computer.
  mobile: (t) => t('v.unknown'),
  os: (t) => t('v.noOs'),
  osWsl: (t) => t('v.noOsWsl'),
  addon: (t) => t('v.addon'),
  any: (t) => t('v.any'),
  cfg: (t) => t('v.unknown'),
  macRam: (t) => t('v.macRam'),
  cpuFast: (t) => t('v.cpuFast'),
  cpu: (t) => t('v.cpuSlow'),
  brand: (t, p) => (p.nvidia ? t('v.needNvidia') : t('v.needGpu')),
  min: (t, p) => t('v.minVram', p.v ?? 1),
  minMac: (t, p) => t('v.minVramMac', p.v ?? 1),
  lim: (t, p) => t('v.limit', p.r ?? 0),
  ram: (t, p) => t('v.ram', p.ram ?? 0),
  ok: (t) => t('v.ok'),
}

export function verdict(m: CatalogItem, pc: PC | null, byId: Record<string, CatalogItem>, t: Translate): Verdict {
  const v = verdictCode(m, pc, (id) => byId[id])
  const text = VERDICT_TEXTS[v.code](t, v.params)
  const from = v.from[0]
  return from ? { k: v.k, t: text, from } : { k: v.k, t: text }
}
