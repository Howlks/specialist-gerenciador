// The product repository on GitHub and its counts (manager/community.md R10, R11): one rule for the data build that writes
// them into the app feed, the agent that filters the feed and the window that shows them.

/** The product repository: what the data build reads and the default of the window's GitHub link. */
export const PRODUCT_REPO = 'Howlks/specialist-gerenciador'

/** A GitHub repository as `owner/name`: the owner is a GitHub login, the name up to 100 letters, digits, `.`, `_` or `-`. */
export const GITHUB_REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/

/** A count only as a whole number of 0 or more; anything else is unknown (null). */
export const wholeCount = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** The repository with its star and fork counts; a count of `null` is unknown. */
export interface GithubCounts {
  repo: string
  stars: number | null
  forks: number | null
}

/** The repository and its counts: null when `repo` is not `owner/name`; a count that is not a whole number of 0 or more becomes null. */
export function readGithubCounts(raw: unknown): GithubCounts | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const x = raw as { repo?: unknown; stars?: unknown; forks?: unknown }
  if (typeof x.repo !== 'string' || !GITHUB_REPO.test(x.repo)) return null
  return { repo: x.repo, stars: wholeCount(x.stars), forks: wholeCount(x.forks) }
}

/** The repository of a `https://github.com/owner/name` address (with or without `.git` and what follows); null for any other. */
export function githubRepoOf(url: unknown): string | null {
  const m = /^https:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i.exec(String(url ?? ''))
  if (!m) return null
  const repo = `${m[1]}/${m[2]!.replace(/\.git$/i, '')}`
  return GITHUB_REPO.test(repo) ? repo : null
}
