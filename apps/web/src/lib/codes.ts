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

// A code alone or inside a /pack?c= link (maybe encoded). Not inside a longer word, so "SAP-" (a profile) never counts.
const CODE_IN_TEXT = /(?<![A-Za-z0-9])(?:SA|PLUG|PAC)-[A-Za-z0-9_+/%=-]+/gi

/** The first code in a text with an id of this catalog, or "" (site/drive-share.md R5). */
export function findCode(text: string): string {
  for (const m of String(text || '').matchAll(CODE_IN_TEXT)) {
    let code = m[0]
    try {
      code = decodeURIComponent(code)
    } catch {
      // a lone % stays as it is and the reader refuses it
    }
    if (readCode(code).ids.length) return code
  }
  return ''
}

/** Code ids that exist in the catalog, in order, without repeats. An invalid code returns []. */
export const codeIds = (code: string) => readCode(code).ids
