// Whether a change may happen: what it would write or run against our review and the policies (core/team-policy.md R15, R21,
// R23). The one place both programs ask, for a switch, an install, an update, a return, an undo, a restore and a profile.
import { itemsBehind } from './connector-items.ts'
import { isBlockedItem } from './filters.ts'
import { type PolicySource, type RefusedItem, heldItems, refusedItems } from './policy.ts'
import type { CatalogItem } from './types.ts'

/** One thing of a change, as the catalog knows it: by its name and by what it runs. */
export interface Changed {
  catalogId?: string | null | undefined
  /** `null`: what comes cannot be read before it is there. */
  runs?: readonly string[] | null | undefined
}

export interface ChangeCheck<T extends Changed> {
  /** Items our review blocked. It keeps them from coming in or moving to another version, never from leaving. */
  blocked: string[]
  refused: RefusedItem[]
  /** With a policy, what nobody can read is not let in. */
  unread: T[]
  /** What a policy requires and the change would take out. */
  required: ReturnType<typeof heldItems>
}

export function checkChange<T extends Changed>({ enable = [], leave = [] }: { enable?: readonly T[]; leave?: readonly T[] }, sources: readonly PolicySource[], byId: Record<string, CatalogItem | undefined>): ChangeCheck<T> {
  const idsOf = (list: readonly T[]) => [...new Set(list.flatMap(itemsBehind))]
  const comes = idsOf(enable)
  return {
    blocked: comes.filter((id) => isBlockedItem(byId[id])),
    refused: refusedItems(comes, byId, sources),
    unread: sources.length ? enable.filter((i) => i.runs === null) : [],
    required: heldItems(idsOf(leave), byId, sources),
  }
}

/** The reason of `unread`, in words. */
export const UNREAD = {
  pt: 'o que ele roda não pode ser lido antes de instalar, e há uma política para conferir',
  en: 'what it runs cannot be read before it is installed, and there is a policy to check it with',
}