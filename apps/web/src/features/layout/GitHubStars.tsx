'use client'
// "Star on GitHub" with the stars and forks of the product repository (docs/specs/site/github-stars.md). The counts come
// from the build (catalog/repo.json); the browser asks the public GitHub API once per tab for fresher ones and keeps
// the answer in sessionStorage. No token, no cookie, no script from GitHub. Without a count, only the link shows.
import { useEffect, useState } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Language } from '@/lib/i18n/detect'
import { shortNumber } from '@/lib/format'
import { Icon } from '@/components/Icon'
import s from './GitHubStars.module.css'

export const GITHUB_SESSION_KEY = 'specialist-agent-github'

interface Counts {
  stars: number | null
  forks: number | null
}

/** 842, 1,2 mil (pt) or 1.2k (en). */
export function countLabel(n: number, lang: Language): string {
  if (n < 1000) return String(n)
  const text = shortNumber(n, lang)
  return lang === 'en' ? text.replace(/K$/, 'k') : text
}

const whole = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

function readSession(): Counts | null {
  try {
    const raw = sessionStorage.getItem(GITHUB_SESSION_KEY)
    if (!raw) return null
    const j = JSON.parse(raw) as Record<string, unknown>
    return { stars: whole(j.stars), forks: whole(j.forks) }
  } catch {
    return null
  }
}

/** Null when neither count is known. */
const known = (c: Counts) => (c.stars === null && c.forks === null ? null : c)

let asked: Promise<Counts | null> | null = null

/** One request per tab (sessionStorage lives in one tab), shared by every copy of the control on the page. */
export function refreshCounts(repo: string, f: typeof fetch = fetch): Promise<Counts | null> {
  const stored = readSession()
  if (stored) return Promise.resolve(known(stored))
  asked ??= f(`https://api.github.com/repos/${repo}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/vnd.github+json' } })
    .then(async (r): Promise<Record<string, unknown>> => (r.ok ? ((await r.json()) as Record<string, unknown>) : {}))
    .catch((): Record<string, unknown> => ({}))
    .then((j) => {
      const counts = { stars: whole(j.stargazers_count), forks: whole(j.forks_count) }
      try {
        // A failed answer (limit, offline, blocked) is stored too, as unknown counts, so the tab does not ask again.
        sessionStorage.setItem(GITHUB_SESSION_KEY, JSON.stringify(counts))
      } catch {
        // no storage: the counts last in this page only
      }
      return known(counts)
    })
  return asked
}

/** Test helper: forget the shared request. */
export const _resetGitHubAsk = () => {
  asked = null
}

/** `compact` (the header row): the star and the star count only, or the star and "GitHub" without a count. */
export function GitHubStars({ variant = 'pill', className }: { variant?: 'pill' | 'band' | 'menu' | 'compact'; className?: string }) {
  const T = useT()
  const { github } = useConfig()
  const [counts, setCounts] = useState<Counts>({ stars: github.stars, forks: github.forks })
  useEffect(() => {
    let live = true
    refreshCounts(github.repo).then((c) => {
      if (!live || !c) return
      setCounts((old) => {
        const next = { stars: c.stars ?? old.stars, forks: c.forks ?? old.forks }
        return next.stars === old.stars && next.forks === old.forks ? old : next
      })
    })
    return () => {
      live = false
    }
  }, [github.repo])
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
