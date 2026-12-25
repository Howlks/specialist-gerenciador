// Community packs arrive as GitHub issues, with the setup code. Curation marks the approved ones.
export const DEFAULT_REPO = 'Howlks/specialist-gerenciador'

/** Accepts "owner/repo" or the GitHub address and returns "owner/repo". */
export function normalizeRepo(value: unknown): string {
  const s = String(value ?? '').trim().replace(/\.git$/, '').replace(/\/+$/, '')
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/)
  return m ? m[1] : DEFAULT_REPO
}

/** The title filled in: the first three names and how many more. The robot drops a pack with no title (R21). */
const packTitle = (names: readonly string[]) => `Pack: ${names.slice(0, 3).join(', ').slice(0, 72)}${names.length > 3 ? ` +${names.length - 3}` : ''}`

export function submitPackUrl(repo: string, codigo: string, names: readonly string[]): string {
  const q = new URLSearchParams({ template: 'pack.yml', title: packTitle(names), codigo, itens: names.join(', ') })
  return `https://github.com/${normalizeRepo(repo)}/issues/new?${q}`
}

const newIssue = (repo: string, fields: Record<string, string>) => `https://github.com/${normalizeRepo(repo)}/issues/new?${new URLSearchParams(fields)}`

/** The options of the form's task field (.github/ISSUE_TEMPLATE/profile.yml), as GitHub prefills them. */
const TASK_OPTION: Readonly<Record<string, string>> = { web: 'web', video: 'video · vídeo', games: 'games · jogos', data: 'data · dados', writing: 'writing · escrita', other: 'other · outra' }

/** The "Send a profile" form with the code, the task and what it is for filled in (site/profile-showcase.md R20). */
export const submitProfileUrl = (repo: string, p: { code: string; name: string; note: string; task: string }): string =>
  newIssue(repo, { template: 'profile.yml', title: `Profile · Perfil: ${p.name}`, code: p.code, task: TASK_OPTION[p.task] ?? TASK_OPTION.other!, purpose: p.note })

/** The "Suggest a project" form (site/community-hub.md R17). */
export const suggestProjectUrl = (repo: string): string => newIssue(repo, { template: 'suggest-project.yml' })

/** The bug form (site/community-hub.md R17). */
export const bugUrl = (repo: string): string => newIssue(repo, { template: 'bug.yml' })

/** The "Suggest a product" form (site/recommended.md R11): it adds no product and no affiliate link by itself. */
export const suggestProductUrl = (repo: string): string => newIssue(repo, { template: 'suggest-product.yml' })

/** The "Suggest a video" form, for who makes videos about catalog items (site/community-hub.md R17). */
export const suggestVideoUrl = (repo: string): string => newIssue(repo, { template: 'creator-video.yml' })

/** The site's address (`brand.url`), without the final slash; the public site when it is empty. */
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
 * The report form asking to fix or remove a creator page (site/creator-page.md R5), with the page's address filled in.
 * The repository has no blank issue, so a link without a form would end in the list of forms.
 */
export const creatorFixUrl = (repo: string, site: string, name: string, path: string): string =>
  newIssue(repo, { template: 'report.yml', title: `Creator page · Página do criador: ${name}`, pagina: `${siteBase(site)}${path}` })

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
