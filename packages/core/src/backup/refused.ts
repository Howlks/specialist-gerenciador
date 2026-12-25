// What a copy that comes back, from Git or from Drive, may not bring in (core/git-backup.md R22,
// manager/drive-backup-and-export.md R13a). Pure: the callers give the catalog and the policies.
import { indexCatalog, securityLevel } from '../catalog.ts'
import { isBlockedItem } from '../filters.ts'
import { refusedItems, type PolicySource, type RefusedItem } from '../policy.ts'
import type { Catalog, CatalogItem } from '../types.ts'
import { withNewer } from '../newer-types.ts'
import { linkerOf, namesInAi, namesOf } from './private.ts'

/** Why an item of a copy does not come in: a policy refuses it, or curation blocked it. */
export type Refusal = { policy: RefusedItem } | { blocked: CatalogItem }

export type RefusedRecord = { id: string; ai: string } & Refusal

/**
 * An item of a copy by the rules of an install (core/install-plan.md): judged by the id the record gives and by the one
 * its name has in this computer's catalog, because the copy may leave its own out. `risk` is the item the security
 * analysis found risk in.
 */
export function installJudge(asked: Catalog | null, policies: readonly PolicySource[]): (record: Record<string, unknown>) => { refusal: Refusal | null; risk: CatalogItem | null } {
  const catalog = asked && withNewer(asked)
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

/**
 * The library records of a copy without the refused ones. The catalog item the copy gives to
 * one of the others becomes the one of the names it has in the AI, as for what is there now: the copy could say any.
 */
export function withoutRefused(stored: readonly unknown[], { catalog, policies }: { catalog: Catalog | null; policies: readonly PolicySource[] }): { stored: unknown[]; refused: RefusedRecord[] } {
  const refused: RefusedRecord[] = []
  const judge = installJudge(catalog, policies)
  const link = linkerOf(catalog && withNewer(catalog))
  const kept = stored.flatMap((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return [r]
    const record = r as Record<string, unknown>
    const { refusal } = judge(record)
    if (refusal) {
      refused.push({ id: String(record.id), ai: String(record.ai), ...refusal })
      return []
    }
    const { catalogId, ...rest } = record
    if (typeof catalogId !== 'string') return [rest]
    const id = namesInAi(record).map((n) => link(n)?.id).find(Boolean)
    return [id ? { ...rest, catalogId: id } : rest]
  })
  return { stored: kept, refused }
}
