// The live star and fork counts of the product repository for the window (docs/specs/manager/community.md R14, R15).
// The window may only talk to the agent (connect-src 'self'), so the agent asks GitHub's public API with the core's rules
// (packages/core/src/github-counts.ts): real numbers, 0 included; a failure keeps the last good counts; at most one
// request a minute; a wait after a rate limit. No token, no cookie. The entry lives in memory, shared by every window.
import { askGitHubCounts, mergeCounts, readCountsEntry, type CountsStorage, type GitHubCounts } from '@specialist-agent/core/github-counts'
import type { FetchLike } from './catalog.ts'

/** A request that takes longer than this is a failure (the last good counts stay). */
export const GITHUB_COUNTS_TIMEOUT_MS = 15_000

export interface GitHubCountsDeps {
  /** Without it, nothing is asked: the stored counts, or null. */
  fetch?: FetchLike
  now?: () => number
  /** `SA_NO_NET`: nothing is asked. */
  offline?: () => boolean
}

export type GitHubCountsSource = ReturnType<typeof createGitHubCounts>

export function createGitHubCounts(d: GitHubCountsDeps) {
  const memory = new Map<string, string>()
  const storage: CountsStorage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => void memory.set(key, value),
  }
  const now = d.now ?? (() => Date.now())
  const offline = d.offline ?? (() => !!process.env.SA_NO_NET)
  /** The request in flight per repository: the windows that ask at the same time wait for the same one. */
  const asking = new Map<string, Promise<GitHubCounts | null>>()
  const keyOf = (repo: string) => `github:${repo}`
  const stored = (key: string) => mergeCounts(readCountsEntry(storage, key), null)

  /** The counts of `repo` (`owner/name`, already checked by the caller): asked again only when the core's rules allow it. */
  function get(repo: string): Promise<GitHubCounts | null> {
    const key = keyOf(repo)
    const f = d.fetch
    if (!f || offline()) return Promise.resolve(stored(key))
    let p = asking.get(key)
    if (!p) {
      // Same arguments as the core's request, with a time limit: a hung request would hold every window's call.
      const timed = ((url: string, init?: Parameters<FetchLike>[1]) => f(url, { ...init, signal: AbortSignal.timeout(GITHUB_COUNTS_TIMEOUT_MS) })) as unknown as typeof fetch
      p = askGitHubCounts({ repo, key, fetch: timed, now, storage }).finally(() => asking.delete(key))
      asking.set(key, p)
    }
    return p
  }

  return { get }
}
