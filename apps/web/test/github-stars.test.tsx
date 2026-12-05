// The GitHub counter (docs/specs/site/github-stars.md): the counts of the build, one browser request per session kept in
// sessionStorage, the link opens the repository in a new tab, and without counts only the link shows.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPublicConfig } from '@/lib/config'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { GITHUB_SESSION_KEY, GitHubStars, _resetGitHubAsk, countLabel, refreshCounts } from '@/features/layout/GitHubStars'
import { Providers } from './support'

const REPO = 'Howlks/specialist-gerenciador'
const built = buildPublicConfig({}, {}, { repo: REPO, stars: 1234, forks: 56 })
const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response)

beforeEach(() => {
  sessionStorage.clear()
  _resetGitHubAsk()
})

describe('GitHub counter', () => {
  it('short counts in each language', () => {
    expect(countLabel(842, 'pt')).toBe('842')
    expect(countLabel(842, 'en')).toBe('842')
    expect(countLabel(1234, 'pt')).toMatch(/^1,2\smil$/)
    expect(countLabel(1234, 'en')).toBe('1.2k')
  })

  it('the build counts: a link to the repository in a new tab, named from the words on it, with the whole numbers read out', () => {
    sessionStorage.setItem(GITHUB_SESSION_KEY, '{}')
    render(<Providers config={built}><GitHubStars /></Providers>)
    const link = screen.getByRole('link', { name: 'GitHub: Specialist Agent, 1.234 estrelas e 56 forks. Abre numa nova aba.' })
    expect(link.hasAttribute('aria-label')).toBe(false)
    expect(link.getAttribute('href')).toBe(`https://github.com/${REPO}`)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(seen(link)).toMatch(/^GitHub1,2\smil56$/)
  })

  it('without counts (no internet at build time, GitHub limit): only the link', () => {
    sessionStorage.setItem(GITHUB_SESSION_KEY, '{}')
    render(<Providers><GitHubStars variant="band" /></Providers>)
    const link = screen.getByRole('link', { name: 'Dar estrela no GitHub: Specialist Agent. Abre numa nova aba.' })
    expect(seen(link)).toBe('Dar estrela no GitHub')
    expect(link.getAttribute('href')).toBe(`https://github.com/${REPO}`)
  })

  it('asks the public API once per session, without cookies or referrer, and keeps the answer', async () => {
    const f = answer({ stargazers_count: 7, forks_count: 2, owner: { login: 'x' } })
    await expect(refreshCounts(REPO, f)).resolves.toEqual({ stars: 7, forks: 2 })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.github.com/repos/${REPO}`)
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
    expect(JSON.parse(sessionStorage.getItem(GITHUB_SESSION_KEY)!)).toEqual({ stars: 7, forks: 2 })
    // another page of the same session: the stored answer, no new request
    _resetGitHubAsk()
    await expect(refreshCounts(REPO, f)).resolves.toEqual({ stars: 7, forks: 2 })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('a refused or failed request is kept as unknown, so the session does not ask again', async () => {
    const refused = answer({ message: 'API rate limit exceeded' }, false)
    await expect(refreshCounts(REPO, refused)).resolves.toBeNull()
    _resetGitHubAsk()
    await expect(refreshCounts(REPO, refused)).resolves.toBeNull()
    expect(refused).toHaveBeenCalledTimes(1)

    sessionStorage.clear()
    _resetGitHubAsk()
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(refreshCounts(REPO, offline)).resolves.toBeNull()
    expect(JSON.parse(sessionStorage.getItem(GITHUB_SESSION_KEY)!)).toEqual({ stars: null, forks: null })
  })

  it('the fresher counts replace the build ones; every copy on the page shares one request', async () => {
    const f = answer({ stargazers_count: 2000, forks_count: 60 })
    vi.stubGlobal('fetch', f)
    try {
      render(
        <Providers config={built}>
          <GitHubStars />
          <GitHubStars variant="band" />
        </Providers>,
      )
      await waitFor(() => expect(screen.getAllByRole('link', { name: /2\.000 estrelas e 60 forks/ })).toHaveLength(2))
      expect(f).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('compact, for the header row: the star and the star count only (the whole name in the tooltip), or "GitHub" without a count', () => {
    sessionStorage.setItem(GITHUB_SESSION_KEY, '{}')
    const { unmount } = render(<Providers config={built}><GitHubStars variant="compact" /></Providers>)
    const name = 'GitHub: Specialist Agent, 1.234 estrelas e 56 forks. Abre numa nova aba.'
    const link = screen.getByRole('link', { name })
    expect(seen(link)).toMatch(/^1,2\smil$/)
    expect(link.getAttribute('title')).toBe(name)
    unmount()
    render(<Providers><GitHubStars variant="compact" /></Providers>)
    expect(seen(screen.getByRole('link', { name: 'GitHub: Specialist Agent. Abre numa nova aba.' }))).toBe('GitHub')
  })

  it('in English: singular, English digits and words', () => {
    sessionStorage.setItem(GITHUB_SESSION_KEY, '{}')
    render(
      <Providers config={buildPublicConfig({}, {}, { repo: REPO, stars: 1, forks: 1200 })}>
        <LanguageSwitch />
        <GitHubStars variant="band" />
      </Providers>,
    )
    expect(screen.getByRole('link', { name: 'Dar estrela no GitHub: Specialist Agent, 1 estrela e 1.200 forks. Abre numa nova aba.' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'to-en' }))
    const link = screen.getByRole('link', { name: 'Star on GitHub: Specialist Agent, 1 star and 1,200 forks. Opens in a new tab.' })
    expect(seen(link)).toBe('Star on GitHub11.2k')
  })
})

/** The text on screen: without what only screen readers get. */
function seen(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.sr').forEach((n) => n.remove())
  return copy.textContent ?? ''
}

function LanguageSwitch() {
  const { setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('en')}>
      to-en
    </button>
  )
}
