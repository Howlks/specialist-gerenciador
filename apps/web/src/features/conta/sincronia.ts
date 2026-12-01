// This browser's setup merged with the Drive profile: the last change wins, item by item
// (rules of the sync package). The profile from the last sync is stored here to show the
// computers even after the 1-hour access expires.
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
      // no storage
    }
  }
}

/** The profile that goes to Drive: the last synced one with this browser's current setup on top. */
export const perfilLocal = (ultimo: Perfil | null, setup: readonly string[], agora = new Date()) => comSetup(ultimo ?? perfilVazio(agora), setup, agora)

/** The setup that stays in this browser after the merge: the profile's picks that exist in the catalog. */
export const setupDoPerfil = (p: Perfil) => escolhidos(p).filter(existeItem)

export const mesmaLista = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Names of the computers that have each item installed. */
export function computadoresPorItem(p: Perfil | null): Map<string, string[]> {
  const mapa = new Map<string, string[]>()
  if (!p) return mapa
  for (const [id, lista] of instaladosPorItem(p)) mapa.set(id, lista.map((d) => d.nome))
  return mapa
}

export const computadores = (p: Perfil | null) => (p ? dispositivos(p) : [])
