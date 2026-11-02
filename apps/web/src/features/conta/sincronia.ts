// O setup deste navegador junto com o perfil do Drive: o que mudou por último vence, item a item
// (regras do pacote sync). O perfil da última sincronização fica guardado aqui para mostrar os
// computadores mesmo depois que o acesso de 1 hora vence.
import { comSetup, dispositivos, escolhidos, instaladosPorItem, normalizarPerfil, perfilVazio, type Perfil } from '@specialist-agent/sync/perfil'
import { existeItem } from '@/lib/catalogo'
import { lerJSON, gravarJSON } from '@/lib/armazenamento'

const CHAVE_PERFIL = 'sa-perfil'

export function perfilGuardado(): Perfil | null {
  const bruto = lerJSON(CHAVE_PERFIL)
  return bruto ? normalizarPerfil(bruto) : null
}

export function guardarPerfil(p: Perfil | null): void {
  if (p) gravarJSON(CHAVE_PERFIL, p)
  else {
    try {
      globalThis.localStorage?.removeItem(CHAVE_PERFIL)
    } catch {
      // sem armazenamento
    }
  }
}

/** O perfil que vai para o Drive: o último sincronizado com o setup atual deste navegador por cima. */
export const perfilLocal = (ultimo: Perfil | null, setup: readonly string[], agora = new Date()) => comSetup(ultimo ?? perfilVazio(agora), setup, agora)

/** O setup que fica neste navegador depois de juntar: os escolhidos do perfil que existem no catálogo. */
export const setupDoPerfil = (p: Perfil) => escolhidos(p).filter(existeItem)

export const mesmaLista = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Nomes dos computadores que têm cada item instalado. */
export function computadoresPorItem(p: Perfil | null): Map<string, string[]> {
  const mapa = new Map<string, string[]>()
  if (!p) return mapa
  for (const [id, lista] of instaladosPorItem(p)) mapa.set(id, lista.map((d) => d.nome))
  return mapa
}

export const computadores = (p: Perfil | null) => (p ? dispositivos(p) : [])
