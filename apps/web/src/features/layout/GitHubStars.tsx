'use client'
// "Star on GitHub" with the stars and forks of the product repository (docs/specs/site/github-stars.md). The counts come
// from the build (catalog/repo.json) first; the browser then asks the public GitHub API with no cookie when the page
// opens, when the tab comes back into view and every 5 minutes while it is visible, so a new or removed star shows by
// itself. The rules (when to ask, the last good counts, the wait after a rate limit) live in
// packages/core/src/github-counts.ts. No token, no cookie, no script from GitHub. Without a count, only the link shows.
import { useEffect, useState } from 'react'
import { GITHUB_COUNTS_EVERY_MS, askGitHubCounts, mergeCounts, readCountsEntry, type CountsStorage, type GitHubCounts } from '@specialist-agent/core/github-counts'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Language } from '@/lib/i18n/detect'
import { shortNumber } from '@/lib/format'
import { Icon } from '@/components/Icon'
import s from './GitHubStars.module.css'

export const GITHUB_SESSION_KEY = 'specialist-agent-github'

/** 842, 1,2 mil (pt) or 1.2k (en). */
export function countLabel(n: number, lang: Language): string {
  if (n < 1000) return String(n)
  const text = shortNumber(n, lang)
  return lang === 'en' ? text.replace(/K$/, 'k') : text
}

// One state per page, shared by every copy of the control: the last good live counts, the request in flight, the
// 5-minute timer and the listeners for the tab coming back into view.
let live: GitHubCounts | null = null
let asked: Promise<GitHubCounts | null> | null = null
let repoAsked = ''
let timer: ReturnType<typeof setInterval> | null = null
const copies = new Set<(c: GitHubCounts | null) => void>()

// The stored answer is also kept in this page's memory, so the minute without a request and the wait after a rate limit
// still hold when the browser refuses sessionStorage (for example with all cookies blocked).
const memory = new Map<string, string>()

/** The stored answer: this page's memory first (always the newest here), then sessionStorage (from an earlier page of the tab). */
const store: CountsStorage = {
  getItem(key) {
    const kept = memory.get(key)
    if (kept !== undefined) return kept
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key, value) {
    memory.set(key, value)
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value)
    } catch {
      // refused: the answer lasts in this page only
    }
  },
}

const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'

/** One request at a time, shared by every copy; the stored answer is reused for a minute without a request. */
export function refreshCounts(repo: string, f: typeof fetch = fetch): Promise<GitHubCounts | null> {
  asked ??= askGitHubCounts({ repo, key: GITHUB_SESSION_KEY, fetch: f, now: () => Date.now(), storage: store })
    .then((c) => {
      // A failure resolves to the last good counts, never to a 0: the live ones of this page stay under them.
      live = mergeCounts(c, live)
      copies.forEach((show) => show(live))
      return live
    })
    .finally(() => {
      // Cleared when it settles, so the next visit, focus or tick can ask again.
      asked = null
    })
  return asked
}

function tick() {
  if (visible()) void refreshCounts(repoAsked)
}

function startTimer() {
  if (timer === null) timer = setInterval(tick, GITHUB_COUNTS_EVERY_MS)
}

function stopTimer() {
  if (timer !== null) clearInterval(timer)
  timer = null
}

/** The tab came back into view or the window got the focus: ask (if the answer is older than a minute) and restart the timer; hidden, nothing runs. */
function onVisibility() {
  if (!visible()) return stopTimer()
  void refreshCounts(repoAsked)
  startTimer()
}

/** A copy of the control joins the page: the first one starts the timer and the listeners, the last one to leave stops them. */
function join(repo: string, show: (c: GitHubCounts | null) => void): () => void {
  repoAsked = repo
  copies.add(show)
  // The answer kept in this tab shows at once, before any request.
  live = mergeCounts(live, readCountsEntry(store, GITHUB_SESSION_KEY))
  if (live) show(live)
  if (copies.size === 1) {
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onVisibility)
    if (visible()) {
      void refreshCounts(repo)
      startTimer()
    }
  }
  return () => {
    copies.delete(show)
    if (copies.size > 0) return
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('focus', onVisibility)
    stopTimer()
  }
}

/** Test helper: forget the page state (the counts, the answer in memory, the request, the timer and the listeners). */
export const _resetGitHubAsk = () => {
  live = null
  memory.clear()
  asked = null
  copies.clear()
  stopTimer()
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
  if (typeof window !== 'undefined') window.removeEventListener('focus', onVisibility)
}

/** `compact` (the header row): the star and the star count only, or the star and "GitHub" without a count. */
export function GitHubStars({ variant = 'pill', className }: { variant?: 'pill' | 'band' | 'menu' | 'compact'; className?: string }) {
  const T = useT()
  const { github } = useConfig()
  const [fresh, setFresh] = useState<GitHubCounts | null>(null)
  useEffect(() => join(github.repo, setFresh), [github.repo])
  // The last good live counts of this tab, each one falling back to the build one.
  const counts = { stars: fresh?.stars ?? github.stars, forks: fresh?.forks ?? github.forks }
  const href = `https://github.com/${github.repo}`
  const parts = [
    counts.stars !== null && T.tn('gh.starsAria', counts.stars, { n: counts.stars.toLocaleString(T.lang === 'en' ? 'en' : 'pt-BR') }),
    counts.forks !== null && T.tn('gh.forksAria', counts.forks, { n: counts.forks.toLocaleString(T.lang === 'en' ? 'en' : 'pt-BR') }),
  ].filter(Boolean)
  // The name comes from the content: the visible word, then (for screen readers only) the whole numbers and the new tab,
  // so a voice command that says what is on the screen reaches the link.
  const word = T.t(variant === 'band' ? 'gh.star' : 'gh.short')
  const tail = T.t('gh.tail', { counts: parts.length ? `, ${parts.join(T.lang === 'en' ? ' and ' : ' e ')}` : '' })
  const compact = variant === 'compact'
  const onlyNumber = compact && counts.stars !== null
  return (
    <a className={[s.gh, s[variant], className].filter(Boolean).join(' ')} href={href} target="_blank" rel="noopener noreferrer" title={onlyNumber ? word + tail : undefined}>
      <span className={s.lead}>
        <Icon name="star" />
        {onlyNumber ? (
          <>
            <span className={s.num} aria-hidden="true">
              {countLabel(counts.stars!, T.lang)}
            </span>
            <span className="sr">{word}</span>
          </>
        ) : (
          <span className={s.word}>{word}</span>
        )}
        <span className="sr">{tail}</span>
      </span>
      {!compact && (counts.stars !== null || counts.forks !== null) && (
        <span className={s.counts} aria-hidden="true">
          {counts.stars !== null && <span className={s.count}>{countLabel(counts.stars, T.lang)}</span>}
          {counts.forks !== null && (
            <span className={s.count}>
              <Icon name="fork" />
              {countLabel(counts.forks, T.lang)}
            </span>
          )}
        </span>
      )}
    </a>
  )
}
