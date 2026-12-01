/** Key of the state saved in this browser, the same as the old site. */
export const CHAVE_ESTADO = 'specialist-agent-v1'

// localStorage with protection: in an incognito tab, with storage blocked or outside the browser, nothing breaks.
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
    // no storage: the state only lasts in this tab
  }
}
