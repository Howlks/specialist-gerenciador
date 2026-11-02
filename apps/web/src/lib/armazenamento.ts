/** Chave do estado salvo neste navegador, a mesma do site antigo. */
export const CHAVE_ESTADO = 'specialist-agent-v1'

// localStorage com proteção: em aba anônima, com o armazenamento bloqueado ou fora do navegador, nada quebra.
export function lerJSON(chave: string): unknown {
  try {
    const texto = globalThis.localStorage?.getItem(chave)
    return texto ? JSON.parse(texto) : null
  } catch {
    return null
  }
}

export function gravarJSON(chave: string, valor: unknown): void {
  try {
    globalThis.localStorage?.setItem(chave, JSON.stringify(valor))
  } catch {
    // sem armazenamento: o estado vale só nesta aba
  }
}
