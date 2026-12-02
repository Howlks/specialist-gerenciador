// Community packs arrive as GitHub issues, with the setup code. Curation marks the approved ones.
export const DEFAULT_REPO = 'Howlks/specialist-gerenciador'

/** Accepts "owner/repo" or the GitHub address and returns "owner/repo". */
export function normalizeRepo(value: unknown): string {
  const s = String(value ?? '').trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/)
  return m ? m[1] : DEFAULT_REPO
}

export function submitPackUrl(repo: string, codigo: string, names: readonly string[]): string {
  const q = new URLSearchParams({ template: 'pack.yml', title: 'Pack: ', codigo, itens: names.join(', ') })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}
