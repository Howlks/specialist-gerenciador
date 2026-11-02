// Transforma o que a pessoa digitou (ids, combos, códigos) na lista final, com dependências.
import { decodeCode, isSetupCode } from './codes.ts'
import { norm } from './text.ts'
import type { Catalog, CatalogIndex, CatalogItem, Pack } from './types.ts'

export type Used = { target: string; kind: 'combo'; pack: Pack } | { target: string; kind: 'code'; ids: string[] }
export interface Unknown {
  target: string
  kind: 'combo' | 'code' | 'item'
  fromCode?: string
}

/** Alvos aceitos: id de item, combo:<id> (ou só o id do combo) e código SA-/PLUG-/PAC-. */
export function resolveTargets(targets: readonly unknown[], index: CatalogIndex): { ids: string[]; unknown: Unknown[]; used: Used[] } {
  const { byId, packById } = index
  const ids: string[] = []
  const unknown: Unknown[] = []
  const used: Used[] = []
  const push = (id: string) => {
    if (!ids.includes(id)) ids.push(id)
  }
  for (const raw of targets) {
    const t = String(raw || '').trim()
    if (!t) continue
    const low = t.toLowerCase()
    const combo = low.match(/^(?:combo|pacote|pack):(.+)$/)
    if (combo) {
      const p = packById[combo[1]!]
      if (p) {
        p.mods.forEach(push)
        used.push({ target: t, kind: 'combo', pack: p })
      } else unknown.push({ target: t, kind: 'combo' })
      continue
    }
    if (isSetupCode(t)) {
      const decoded = decodeCode(t)
      if (!decoded.length) {
        unknown.push({ target: t, kind: 'code' })
        continue
      }
      decoded.filter((id) => byId[id]).forEach(push)
      decoded.filter((id) => !byId[id]).forEach((id) => unknown.push({ target: id, kind: 'item', fromCode: t }))
      used.push({ target: t, kind: 'code', ids: decoded })
      continue
    }
    if (byId[low]) push(low)
    else if (packById[low]) {
      packById[low].mods.forEach(push)
      used.push({ target: t, kind: 'combo', pack: packById[low] })
    } else unknown.push({ target: t, kind: 'item' })
  }
  return { ids, unknown, used }
}

/**
 * Mesma regra do site: cada dependência entra antes de quem precisa dela.
 * "why" diz quem puxou cada dependência que a pessoa não escolheu.
 */
export function resolveDeps(requested: readonly string[], byId: Record<string, Pick<CatalogItem, 'deps'>>): { ids: string[]; why: Record<string, string> } {
  const ids: string[] = []
  const why: Record<string, string> = {}
  const wanted = new Set(requested)
  const visiting = new Set<string>()
  const add = (id: string) => {
    const m = byId[id]
    if (!m || ids.includes(id) || visiting.has(id)) return
    visiting.add(id)
    for (const d of m.deps || []) {
      if (!wanted.has(d) && !ids.includes(d) && !(d in why)) why[d] = id
      add(d)
    }
    visiting.delete(id)
    ids.push(id)
  }
  requested.forEach(add)
  return { ids, why }
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[b.length]!
}

/** Sugestões para quando a pessoa digita um id que não existe. */
export function suggest(target: unknown, cat: Pick<Catalog, 'itens' | 'pacotes'>, limit = 3): string[] {
  const q = norm(String(target).replace(/^(?:combo|pacote|pack):/i, ''))
  if (!q) return []
  const scored: { s: number; stars: number; label: string }[] = []
  const score = (id: string, name: string) => {
    if (id.includes(q) || q.includes(id)) return 3
    if (norm(name).includes(q)) return 2
    return distance(q, id) <= Math.max(1, Math.floor(id.length / 4)) ? 1 : 0
  }
  for (const m of cat.itens) {
    const s = score(m.id, m.name)
    if (s) scored.push({ s, stars: m.gh.estrelas || 0, label: m.id })
  }
  for (const p of cat.pacotes) {
    const s = score(p.id, p.name)
    if (s) scored.push({ s, stars: 0, label: 'combo:' + p.id })
  }
  return scored.sort((a, b) => b.s - a.s || b.stars - a.stars).slice(0, limit).map((x) => x.label)
}
