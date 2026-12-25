// What a copy that comes back, from Git or from Drive, may not bring in (core/git-backup.md R22,
// manager/drive-backup-and-export.md R13a). Pure: the callers give the catalog and the policies.
import { indexCatalog, securityLevel } from '../catalog.ts'
import { isBlockedItem } from '../filters.ts'
import { refusedItems, type PolicySource, type RefusedItem } from '../policy.ts'
import type { Catalog, CatalogItem } from '../types.ts'
import { linkerOf, namesOf } from './private.ts'

/** Why an item of a copy does not come in: a policy refuses it, or curation blocked it. */
export type Refusal = { policy: RefusedItem } | { blocked: CatalogItem }

export type RefusedRecord = { id: string; ai: string } & Refusal

/**
 * An item of a copy by the rules of an install (core/install-plan.md): judged by the id the record gives and by the one
 * its name has in this computer's catalog, because the copy may leave its own out. `risk` is the item the security
 * analysis found risk in.
 */
export function installJudge(catalog: Catalog | null, policies: readonly PolicySource[]): (record: Record<string, unknown>) => { refusal: Refusal | null; risk: CatalogItem | null } {
  const byId = catalog ? indexCatalog(catalog).byId : {}
  const link = linkerOf(catalog)
  return (r) => {
    const ids = [...new Set([...(typeof r.catalogId === 'string' ? [r.catalogId] : []), ...namesOf(r).flatMap((n) => link(n)?.id ?? [])])]
    const items = ids.flatMap((id) => (Object.hasOwn(byId, id) && byId[id] ? [byId[id]] : []))
    const policy = refusedItems(ids, byId, policies)[0]
    const blocked = items.find(isBlockedItem)
    return { refusal: policy ? { policy } : blocked ? { blocked } : null, risk: items.find((m) => securityLevel(m) === 'risk') ?? null }
  }
}

/** The library records of a copy without the refused ones. */
export function withoutRefused(stored: readonly unknown[], { catalog, policies }: { catalog: Catalog | null; policies: readonly PolicySource[] }): { stored: unknown[]; refused: RefusedRecord[] } {
  const refused: RefusedRecord[] = []
  const judge = installJudge(catalog, policies)
  const kept = stored.filter((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return true
    const record = r as Record<string, unknown>
    const { refusal } = judge(record)
    if (refusal) refused.push({ id: String(record.id), ai: String(record.ai), ...refusal })
    return !refusal
  })
  return { stored: kept, refused }
}
