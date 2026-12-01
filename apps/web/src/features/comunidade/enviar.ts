// Community packs arrive as GitHub issues, with the setup code. Curation marks the approved ones.
export const REPO_PADRAO = 'Howlks/specialist-gerenciador'

/** Accepts "owner/repo" or the GitHub address and returns "owner/repo". */
export function normalizarRepo(valor: unknown): string {
  const s = String(valor ?? '').trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/)
  return m ? m[1] : REPO_PADRAO
}

export function urlEnviarPack(repo: string, codigo: string, nomes: readonly string[]): string {
  const q = new URLSearchParams({ template: 'pack.yml', title: 'Pack: ', codigo, itens: nomes.join(', ') })
  return `https://github.com/${normalizarRepo(repo)}/issues/new?${q}`
}
