// Setup codes (SA-...), with the core package rule, filtered by this site's catalog.
import { decodeCode, encodeSetup } from '@specialist-agent/core/codes'
import { itemExists } from './catalog'

/** Always the core's "SA-" prefix: every reader (site, manager, terminal, links) only knows the core prefixes. */
export const setupCode = (ids: readonly string[]) => encodeSetup(ids)

/** A code read against the catalog: `ids` are in it (in order, without repeats), `missing` no longer are. */
export interface ReadCode {
  ids: string[]
  missing: string[]
}

/** Reads a code: an invalid one gives no ids and nothing missing. */
export function readCode(code: string): ReadCode {
  const all = decodeCode(code)
  return { ids: all.filter(itemExists), missing: all.filter((id) => !itemExists(id)) }
}

/** Code ids that exist in the catalog, in order, without repeats. An invalid code returns []. */
export const codeIds = (code: string) => readCode(code).ids
