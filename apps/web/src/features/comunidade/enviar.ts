// Packs da comunidade chegam como issues no GitHub, com o código do setup. A curadoria marca as aprovadas.
export const REPO_PADRAO = 'Howlks/specialist-gerenciador'

/** Aceita "dono/repo" ou o endereço do GitHub e devolve "dono/repo". */
export function normalizarRepo(valor: unknown): string {
  const s = String(valor ?? '').trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/)
  return m ? m[1] : REPO_PADRAO
}

export function urlEnviarPack(repo: string, codigo: string, nomes: readonly string[]): string {
  const q = new URLSearchParams({ template: 'pack.yml', title: 'Pack: ', codigo, itens: nomes.join(', ') })
  return `https://github.com/${normalizarRepo(repo)}/issues/new?${q}`
}
