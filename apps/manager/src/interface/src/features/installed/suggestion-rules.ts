// Suggestions of the installed screen: complete a pack, similar items and the most popular.
import { isBlockedItem } from '@specialist-agent/core/filters'
import type { Catalog, CatalogItem, Pack } from '../../../../shared/catalog'

export interface Suggestion {
  why: 'pack' | 'related' | 'popular'
  item: CatalogItem
  ids: string[]
  pack?: Pack
}

const POPULAR = ['superpowers', 'frontend-design', 'anthropic-skills', 'claude-hud', 'ui-ux-pro-max', 'context7']

export function suggestions(cat: Catalog, byId: Record<string, CatalogItem>, have: Set<string>, fitsPc: (m: CatalogItem) => boolean): Suggestion[] {
  // Curation blocked it (security-phase-2 R13): never suggested, and a pack's missing list leaves it out.
  const fits = (m: CatalogItem) => !isBlockedItem(m) && fitsPc(m)
  const out: Suggestion[] = []
  cat.pacotes
    .map((p) => ({ p, miss: p.mods.filter((id) => !have.has(id) && byId[id] && !isBlockedItem(byId[id])) }))
    .filter((x) => x.miss.length && x.miss.length < x.p.mods.length)
    .sort((a, b) => a.miss.length - b.miss.length)
    .slice(0, 2)
    .forEach((x) => out.push({ why: 'pack', item: byId[x.miss[0]!]!, ids: x.miss, pack: x.p }))
  const cats: Record<string, number> = {}
  for (const id of have) for (const c of byId[id]?.cats || []) cats[c] = (cats[c] || 0) + 1
  const score = (m: CatalogItem) => m.cats.reduce((s, c) => s + (cats[c] || 0), 0)
  const taken = new Set(out.map((o) => o.item.id))
  cat.itens
    .filter((m) => !have.has(m.id) && !taken.has(m.id) && !m.gh?.arquivado && fits(m) && m.cats.some((c) => cats[c]))
    .sort((a, b) => score(b) - score(a) || (b.gh?.estrelas || 0) - (a.gh?.estrelas || 0))
    .slice(0, 4 - out.length)
    .forEach((m) => out.push({ why: 'related', item: m, ids: [m.id] }))
  if (out.length < 3) {
    // Like the similar ones: only what runs on the PC and was not archived.
    POPULAR.filter((id) => {
      const m = byId[id]
      return !!m && !have.has(id) && !out.some((o) => o.item.id === id) && !m.gh?.arquivado && fits(m)
    })
      .slice(0, 4 - out.length)
      .forEach((id) => out.push({ why: 'popular', item: byId[id]!, ids: [id] }))
  }
  return out
}
