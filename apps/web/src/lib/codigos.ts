// Setup codes (SA-...), with the core package rule, filtered by this site's catalog.
import { decodeCode, encodeSetup } from '@specialist-agent/core/codes'
import { existeItem } from './catalogo'

/** "SA" in the config becomes the "SA-" prefix. */
export const codigoDoSetup = (ids: readonly string[], prefixo = 'SA') => encodeSetup(ids, `${prefixo.replace(/-$/, '')}-`)

/** Code ids that exist in the catalog, in order, without repeats. An invalid code returns []. */
export const idsDoCodigo = (codigo: string) => decodeCode(codigo).filter(existeItem)
