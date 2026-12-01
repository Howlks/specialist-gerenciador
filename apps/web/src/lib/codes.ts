// Setup codes (SA-...), with the core package rule, filtered by this site's catalog.
import { decodeCode, encodeSetup } from '@specialist-agent/core/codes'
import { itemExists } from './catalog'

/** "SA" in the config becomes the "SA-" prefix. */
export const setupCode = (ids: readonly string[], prefix = 'SA') => encodeSetup(ids, `${prefix.replace(/-$/, '')}-`)

/** Code ids that exist in the catalog, in order, without repeats. An invalid code returns []. */
export const codeIds = (code: string) => decodeCode(code).filter(itemExists)
