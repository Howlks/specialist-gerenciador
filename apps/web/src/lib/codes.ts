// Setup codes (SA-...), with the core package rule, filtered by this site's catalog.
import { decodeCode, encodeSetup } from '@specialist-agent/core/codes'
import { itemExists } from './catalog'

/** Always the core's "SA-" prefix: every reader (site, manager, terminal, links) only knows the core prefixes. */
export const setupCode = (ids: readonly string[]) => encodeSetup(ids)

/** Code ids that exist in the catalog, in order, without repeats. An invalid code returns []. */
export const codeIds = (code: string) => decodeCode(code).filter(itemExists)
