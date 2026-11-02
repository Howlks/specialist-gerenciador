// Códigos de setup (SA-...), com a regra do pacote core, filtrados pelo catálogo deste site.
import { decodeCode, encodeSetup, isSetupCode } from '@specialist-agent/core/codes'
import { existeItem } from './catalogo'

export { isSetupCode }

/** "SA" no config vira o prefixo "SA-". */
export const codigoDoSetup = (ids: readonly string[], prefixo = 'SA') => encodeSetup(ids, `${prefixo.replace(/-$/, '')}-`)

/** Ids do código que existem no catálogo, na ordem, sem repetir. Código inválido devolve []. */
export const idsDoCodigo = (codigo: string) => decodeCode(codigo).filter(existeItem)
