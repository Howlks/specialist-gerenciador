// The live star and fork counts of a GitHub repository (docs/specs/core/github-counts.md): read the public API answer,
// decide when to ask, keep the last good counts after a failure and wait after a rate limit. It touches no page: the
// caller passes in fetch, the clock and the storage. The site's counter uses it, and so does the manager agent for its window.
import { wholeCount } from './github-repo.ts'

export interface GitHubCounts {
  stars: number | null
  forks: number | null
}
/** A good answer is reused without a request for this long (GitHub answers with Cache-Control max-age=60). */
export const GITHUB_COUNTS_FRESH_MS = 60_000
/** While the page is visible, the counts are asked again this often. */
export const GITHUB_COUNTS_EVERY_MS = 5 * 60_000
/** The longest wait after a rate limit (GitHub's limit window is one hour). */
export const GITHUB_COUNTS_MAX_WAIT_MS = 60 * 60_000

/** What the storage keeps: the last good counts, when they came, the wait after a rate limit and when a failed request went out. */
export interface GitHubCountsEntry extends GitHubCounts {
  at: number | null
  waitUntil: number | null
  /** When the last failed request was sent; absent after a good answer. */
  triedAt?: number | null
}

/** The part of sessionStorage (or any other store) the helper uses. */
export interface CountsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** The part of a fetch Response the helper reads. */
interface Answer {
  ok: boolean
  status: number
  headers: { get(name: string): string | null }
  json(): Promise<unknown>
}

// One rule for a count, shared with the build counts of github-repo.ts.
export { wholeCount }

/** The counts of a GitHub API answer; null when it has neither one (a failure). */
export function parseRepoCounts(body: unknown): GitHubCounts | null {
  const j = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const counts = { stars: wholeCount(j.stargazers_count), forks: wholeCount(j.forks_count) }
  return counts.stars === null && counts.forks === null ? null : counts
}

/** The newer counts, each one falling back to the last good one; null when neither is known. */
export function mergeCounts(next: GitHubCounts | null, last: GitHubCounts | null): GitHubCounts | null {
  const stars = next?.stars ?? last?.stars ?? null
  const forks = next?.forks ?? last?.forks ?? null
  return stars === null && forks === null ? null : { stars, forks }
}

const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

function read(storage: CountsStorage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

/** The stored entry, or null when there is none or it cannot be read. */
export function readCountsEntry(storage: CountsStorage | undefined, key: string): GitHubCountsEntry | null {
  const raw = read(storage, key)
  if (!raw) return null
  try {
    const j = JSON.parse(raw) as Record<string, unknown>
    if (!j || typeof j !== 'object') return null
    const entry: GitHubCountsEntry = { stars: wholeCount(j.stars), forks: wholeCount(j.forks), at: time(j.at), waitUntil: time(j.waitUntil) }
    const triedAt = time(j.triedAt)
    if (triedAt !== null) entry.triedAt = triedAt
    return entry
  } catch {
    return null
  }
}

const countsOf = (e: GitHubCountsEntry | null) => mergeCounts(e, null)

const withinMinute = (since: number | null | undefined, now: number) => since != null && now >= since && now - since < GITHUB_COUNTS_FRESH_MS

/** Ask only after a rate-limit wait is over and when the stored answer and the last failed try are older than a minute. */
export function shouldAskGitHub(entry: GitHubCountsEntry | null, now: number): boolean {
  if (!entry) return true
  if (entry.waitUntil !== null && now < entry.waitUntil) return false
  if (withinMinute(entry.at, now) || withinMinute(entry.triedAt, now)) return false
  return true
}

/** Until when to ask nothing after a refused answer: null when it is not a rate limit. */
export function rateLimitWait(status: number, headers: Answer['headers'], now: number): number | null {
  if (status !== 403 && status !== 429) return null
  const retry = headers.get('retry-after')?.trim()
  const remaining = headers.get('x-ratelimit-remaining')?.trim()
  if (!retry && remaining !== '0') return null
  let until: number | null = null
  if (retry && /^\d+$/.test(retry)) until = now + Number(retry) * 1000
  else if (retry && Number.isFinite(Date.parse(retry))) until = Date.parse(retry)
  else {
    const reset = headers.get('x-ratelimit-reset')?.trim()
    if (reset && /^\d+$/.test(reset)) until = Number(reset) * 1000
  }
  if (until === null) until = now + GITHUB_COUNTS_FRESH_MS
  return Math.min(until, now + GITHUB_COUNTS_MAX_WAIT_MS)
}

function write(storage: CountsStorage | undefined, key: string, entry: GitHubCountsEntry) {
  try {
    storage?.setItem(key, JSON.stringify(entry))
  } catch {
    // no storage: the counts last in this page only
  }
}

export const githubRepoApi = (repo: string) => `https://api.github.com/repos/${repo}`

/**
 * Asks GitHub when the stored answer is not fresh and no rate-limit wait is on, and keeps the good answer. Resolves to
 * the counts to show (the new ones over the last good ones), or null when none is known. Never rejects.
 */
export async function askGitHubCounts(opts: { repo: string; key: string; fetch: typeof fetch; now: () => number; storage?: CountsStorage }): Promise<GitHubCounts | null> {
  const { repo, key, storage, now } = opts
  // Called on its own, not as opts.fetch(...): a browser's fetch refuses another `this`.
  const get = opts.fetch
  const entry = readCountsEntry(storage, key)
  const sent = now()
  if (!shouldAskGitHub(entry, sent)) return countsOf(entry)
  /** A failure: the last good counts stay, and the time of the try is kept so the next request waits a minute (R4). */
  const failed = (waitUntil: number | null = null) => {
    write(storage, key, { stars: entry?.stars ?? null, forks: entry?.forks ?? null, at: entry?.at ?? null, waitUntil, triedAt: sent })
    return countsOf(entry)
  }
  let r: Answer
  try {
    // A plain GET with the default cache mode: no If-None-Match (a 304 counts against the limit without a token).
    r = (await get(githubRepoApi(repo), { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/vnd.github+json' } })) as Answer
  } catch {
    return failed()
  }
  if (!r.ok) {
    const t = now()
    const waitUntil = rateLimitWait(r.status, r.headers, t)
    return failed(waitUntil !== null && waitUntil > t ? waitUntil : null)
  }
  let body: unknown
  try {
    body = await r.json()
  } catch {
    return failed()
  }
  const fresh = parseRepoCounts(body)
  const merged = mergeCounts(fresh, countsOf(entry))
  if (!fresh || !merged) return failed()
  write(storage, key, { ...merged, at: now(), waitUntil: null })
  return merged
}
