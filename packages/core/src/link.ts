// Links specialist-agent:// que o site abre com um clique ("Instalar", "Remover", "Desligar").
// O sistema entrega o link ao terminal do agente (registrado só para o usuário, nunca para o computador todo),
// que liga o agente se precisar e abre o gerenciador com o plano. Nada roda sem a pessoa confirmar na janela.
//
// Formato: specialist-agent://<ação>?ids=<alvo>,<alvo>
//   ação: instalar, remover ou desligar
//   alvo: id de item do catálogo, combo:<id do pack> ou um código SA-
// Qualquer outra coisa (outra ação, outro parâmetro, usuário, porta, #, id fora do catálogo) recusa o link inteiro.
import { decodeCode, encodeSetup } from './codes.ts'
import type { CatalogIndex } from './types.ts'

export const PROTOCOLO = 'specialist-agent'
export const ACOES_LINK = ['instalar', 'remover', 'desligar'] as const
export type AcaoLink = (typeof ACOES_LINK)[number]

export interface PedidoLink {
  acao: AcaoLink
  /** Os alvos como vieram (ids, combo:<id> e códigos SA-), sem repetir. */
  alvos: string[]
  /** Os itens do catálogo que os alvos pedem, sem repetir. */
  ids: string[]
}

export const MAX_LINK = 2048
const MAX_ALVOS = 60
const MAX_IDS = 200
/** Acima disso, o pedido de instalação vai como código SA- (o endereço fica curto). */
const MAX_IDS_NA_URL = 30
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/
const COMBO = /^combo:([a-z0-9][a-z0-9._-]{0,63})$/
const CODIGO = /^SA-[A-Za-z0-9_-]{2,1800}$/
// Espaço, controle, aspas e barra invertida nunca aparecem num link válido (o navegador já codifica).
const PROIBIDO = /[\s\x00-\x1f\x7f"'`<>\\]/

export const ehAcaoLink = (v: unknown): v is AcaoLink => typeof v === 'string' && (ACOES_LINK as readonly string[]).includes(v)

/** Lê um link specialist-agent://. Devolve null quando qualquer parte não está na lista permitida. */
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

/** Monta o link que o site abre. Os alvos vão separados por vírgula, cada um codificado. */
export function montarLink(acao: AcaoLink, alvos: readonly string[]): string {
  return `${PROTOCOLO}://${acao}?ids=${alvos.map(encodeURIComponent).join(',')}`
}

/** Para onde a janela do gerenciador vai: o plano de instalação ou a confirmação de remover ou desligar. */
export function caminhoDoPedido(p: Pick<PedidoLink, 'acao' | 'ids'>): string {
  const lista = p.ids.map(encodeURIComponent).join(',')
  if (p.acao === 'instalar') return p.ids.length > MAX_IDS_NA_URL ? '/?codigo=' + encodeURIComponent(encodeSetup(p.ids)) : '/?instalar=' + lista
  return `/?${p.acao}=${lista}`
}
