// Whether an item runs well on the PC of this user. The rule is the core's (packages/core/src/hardware.ts), the same one
// the terminal and the MCP connector use: the window only picks its own text, in its language, for the core's answer.
import { verdict as coreVerdict } from '@specialist-agent/core/hardware'
import type { Requirements } from '@specialist-agent/core/types'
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

/**
 * The window's text for each title the core gives (the core writes in Portuguese only). A title missing here falls back
 * to the kind's label (`vk.<k>`); tests/interface/verdict.test.ts fails when the core gives a title this table lacks.
 */
const TEXTS: Record<string, (t: Translate, r: Requirements) => string> = {
  'Funciona em qualquer PC': (t) => t('v.addon'),
  'Roda em qualquer PC': (t) => t('v.any'),
  'Configure seu PC para saber': (t) => t('v.unknown'),
  'Informe a memória do Mac': (t) => t('v.macRam'),
  'Roda bem até sem placa': (t) => t('v.cpuFast'),
  'Roda, mas devagar': (t) => t('v.cpuSlow'),
  'Não roda bem no seu PC': (t, r) => (r.gpu === 'nvidia' ? t('v.needNvidia') : t('v.needGpu')),
  'Não roda no seu PC': (t, r) => t('v.minVram', r.v || 1),
  'Roda, mas no limite': (t, r) => t('v.limit', r.r ?? 0),
  'Roda, mas a RAM é pouca': (t, r) => t('v.ram', r.ram ?? 0),
  'Roda bem no seu PC': (t) => t('v.ok'),
}
const NO_OS = 'Sem versão para '

/** The window's text for the core's verdict, or null when the core gave a title the window does not know. */
export function verdictText(title: string, r: Requirements, t: Translate): string | null {
  if (title.startsWith(NO_OS)) return t('v.noOs')
  const text = TEXTS[title]
  return text ? text(t, r) : null
}

/** The item whose requirements the core judges: it follows `req.from` while the catalog has the item it points to. */
function decidingItem(m: CatalogItem, byId: Record<string, CatalogItem>): CatalogItem {
  const seen = new Set<string>()
  let cur = m
  while (cur.req?.from && byId[cur.req.from] && !seen.has(cur.id)) {
    seen.add(cur.id)
    cur = byId[cur.req.from]!
  }
  return cur
}

export function verdict(m: CatalogItem, pc: PC | null, byId: Record<string, CatalogItem>, t: Translate): Verdict {
  const core = coreVerdict(m, pc, byId)
  const text = verdictText(core.t, decidingItem(m, byId).req || {}, t) ?? t(`vk.${core.k}`)
  const from = m.req?.from ? byId[m.req.from] : undefined
  return from ? { k: core.k, t: text, from } : { k: core.k, t: text }
}
