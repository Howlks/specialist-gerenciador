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

/** The site's address (`marca.url`), without the final slash; the public site when it is empty. */
export const siteBase = (site: string): string => (site || 'https://specialistagent.com.br').replace(/\/+$/, '')

/**
 * The "Claim an item" form (operations/author-claim.md R1) with its `item` field filled with the item's page address
 * (site/account-page.md R17).
 */
export function claimItemUrl(repo: string, site: string, id: string, name: string): string {
  const q = new URLSearchParams({ template: 'claim.yml', title: `Claim · Autoria: ${name}`, item: `${siteBase(site)}/items/${id}` })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}

/** The empty "Claim an item" form, where the author fills in the item (site/account-page.md R16). */
export function claimFormUrl(repo: string): string {
  const q = new URLSearchParams({ template: 'claim.yml', title: 'Claim · Autoria: ' })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}

/**
 * A new issue asking to fix or remove a creator page (site/creator-page.md R5), with the page's path in the text.
 */
export function creatorFixUrl(repo: string, name: string, path: string): string {
  const q = new URLSearchParams({ title: `Creator page · Página do criador: ${name}`, body: `${path}\n\n` })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}
/**
 * The "Show a creator course" form (site/creator-courses.md R6), with the creator's name in the title and the channel
 * filled in.
 */
export function creatorCourseUrl(repo: string, name: string, channel: string): string {
  const q = new URLSearchParams({ template: 'creator-course.yml', title: `Creator course · Curso do criador: ${name}`, canal: channel })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}

/** The empty "Show a creator course" form, where the creator fills in the channel (site/creator-courses.md R8). */
export function creatorCourseFormUrl(repo: string): string {
  const q = new URLSearchParams({ template: 'creator-course.yml', title: 'Creator course · Curso do criador: ' })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}
