// The live GitHub counts in the window (docs/specs/manager/community.md R14): the window asks the agent, never GitHub,
// when it opens visible, when it gets the focus or becomes visible again, and every 5 minutes while it is visible.
// Hidden or minimized, the timer stops and nothing is asked. A failure or an answer of null changes no number.
import { GITHUB_COUNTS_EVERY_MS, mergeCounts, type GitHubCounts } from '@specialist-agent/core/github-counts'

const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

/**
 * Starts asking through `ask` (the agent's `githubCounts` call) and hands every good answer to `show`, each count over
 * the last good one. Returns the function that stops the timer and the listeners.
 */
export function watchGitHubCounts(ask: () => Promise<GitHubCounts | null>, show: (counts: GitHubCounts) => void): () => void {
  let last: GitHubCounts | null = null
  let busy = false
  let stopped = false
  let timer: ReturnType<typeof setInterval> | null = null

  function refresh() {
    // One call at a time; nothing while hidden.
    if (busy || stopped || !visible()) return
    let p: Promise<GitHubCounts | null>
    try {
      p = ask()
    } catch {
      return
    }
    busy = true
    p.then(
      (c) => {
        const next = mergeCounts(c, last)
        if (stopped || !c || !next) return
        last = next
        show(next)
      },
      () => undefined,
    ).finally(() => {
      busy = false
    })
  }

  const startTimer = () => {
    timer ??= setInterval(refresh, GITHUB_COUNTS_EVERY_MS)
  }
  const stopTimer = () => {
    if (timer !== null) clearInterval(timer)
    timer = null
  }

  /** Back in view or in focus: ask (the agent answers without a request within a minute) and restart the timer; hidden: stop. */
  function onVisibility() {
    if (!visible()) return stopTimer()
    refresh()
    startTimer()
  }

  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('focus', onVisibility)
  onVisibility()

  return () => {
    stopped = true
    stopTimer()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('focus', onVisibility)
  }
}
