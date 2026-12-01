// specialist-agent:// links that the site opens with one click ("Instalar", "Remover", "Desligar").
// The system hands the link to the agent's terminal (registered only for the user, never for the whole computer),
// which starts the agent if needed and opens the manager with the plan. Nothing runs without the user confirming in the window.
//
// Format: specialist-agent://<action>?ids=<target>,<target>
//   action: instalar, remover or desligar
//   target: catalog item id, combo:<pack id> or an SA- code
// Anything else (another action, another parameter, user, port, #, id outside the catalog) rejects the whole link.
import { decodeCode, encodeSetup } from './codes.ts'
import type { CatalogIndex } from './types.ts'

export const PROTOCOLO = 'specialist-agent'
export const ACOES_LINK = ['instalar', 'remover', 'desligar'] as const
export type AcaoLink = (typeof ACOES_LINK)[number]

export interface PedidoLink {
  acao: AcaoLink
  /** The targets as they came (ids, combo:<id> and SA- codes), without repeats. */
  alvos: string[]
  /** The catalog items the targets ask for, without repeats. */
  ids: string[]
}

export const MAX_LINK = 2048
const MAX_ALVOS = 60
const MAX_IDS = 200
/** Above this, the install request goes as an SA- code (the address stays short). */
const MAX_IDS_NA_URL = 30
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/
const COMBO = /^combo:([a-z0-9][a-z0-9._-]{0,63})$/
const CODIGO = /^SA-[A-Za-z0-9_-]{2,1800}$/
// Space, control characters, quotes and backslash never appear in a valid link (the browser already encodes them).
const PROIBIDO = /[\s\x00-\x1f\x7f"'`<>\\]/

export const ehAcaoLink = (v: unknown): v is AcaoLink => typeof v === 'string' && (ACOES_LINK as readonly string[]).includes(v)

/** Reads a specialist-agent:// link. Returns null when any part is not on the allowlist. */
export function lerLink(link: unknown, index: Pick<CatalogIndex, 'byId' | 'packById'>): PedidoLink | null {
  const texto = typeof link === 'string' ? link.trim() : ''
  if (!texto || texto.length > MAX_LINK || PROIBIDO.test(texto)) return null
  let u: URL
  try {
    u = new URL(texto)
  } catch {
    return null
  }
  if (u.protocol !== PROTOCOLO + ':' || u.username || u.password || u.port || u.hash) return null
  const acao = u.hostname.toLowerCase()
  if (!ehAcaoLink(acao) || (u.pathname !== '' && u.pathname !== '/')) return null
  const chaves = [...u.searchParams.keys()]
  if (chaves.length !== 1 || chaves[0] !== 'ids') return null
  const partes = String(u.searchParams.get('ids') || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  if (!partes.length || partes.length > MAX_ALVOS) return null
  const alvos: string[] = []
  const ids: string[] = []
  const por = (id: string) => {
    if (!ids.includes(id)) ids.push(id)
  }
  for (const parte of partes) {
    const baixo = parte.toLowerCase()
    const combo = COMBO.exec(baixo)
    if (ID.test(baixo) && index.byId[baixo]) {
      por(baixo)
      if (!alvos.includes(baixo)) alvos.push(baixo)
    } else if (combo && index.packById[combo[1]!]) {
      index.packById[combo[1]!]!.mods.forEach(por)
      if (!alvos.includes(baixo)) alvos.push(baixo)
    } else if (CODIGO.test(parte)) {
      const doCodigo = decodeCode(parte)
      if (!doCodigo.length || !doCodigo.every((id) => index.byId[id])) return null
      doCodigo.forEach(por)
      if (!alvos.includes(parte)) alvos.push(parte)
    } else return null
  }
  if (!ids.length || ids.length > MAX_IDS) return null
  return { acao, alvos, ids }
}

/** Builds the link the site opens. The targets go separated by commas, each one encoded. */
export function montarLink(acao: AcaoLink, alvos: readonly string[]): string {
  return `${PROTOCOLO}://${acao}?ids=${alvos.map(encodeURIComponent).join(',')}`
}

/** Where the manager window goes: the install plan or the confirmation to remove or disable. */
export function caminhoDoPedido(p: Pick<PedidoLink, 'acao' | 'ids'>): string {
  const lista = p.ids.map(encodeURIComponent).join(',')
  if (p.acao === 'instalar') return p.ids.length > MAX_IDS_NA_URL ? '/?codigo=' + encodeURIComponent(encodeSetup(p.ids)) : '/?instalar=' + lista
  return `/?${p.acao}=${lista}`
}
