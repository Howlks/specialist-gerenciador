# GitHub stars

> Status: ready · Area: site

## What it does
A link to the product repository on GitHub with its star and fork counts, in the header, the menu, the closing band of the home page and the footer. It invites a star with no script, cookie or token from GitHub. The counts are the real ones and follow a new or removed star by themselves, without a new publish of the site.

## Rules
R1. The repository is `Howlks/specialist-gerenciador` (`repo` in `catalog/repo.json`; a value that is not `owner/name` falls back to it). The link opens `https://github.com/<repo>` in a new tab, with `rel="noopener noreferrer"`.
R2. The first counts come from the build: the data step asks the public GitHub API without a token and writes `catalog/repo.json` with `repo`, `stars` and `forks` ([../operations/data-pipeline.md](../operations/data-pipeline.md) R23). With no internet, on the API limit or on any error, the counts are `null` and the build goes on. They show until a live answer comes (R3).
R3. In the browser, the control asks `https://api.github.com/repos/<repo>` with the shared rules of [../core/github-counts.md](../core/github-counts.md): a plain GET with no cookie, no referrer and no `If-None-Match`. It asks when the page opens, when the tab becomes visible again (`visibilitychange`) or the window gets the focus, so someone who starred on GitHub and comes back sees it, and every 5 minutes while the tab is visible; nothing runs while the tab is hidden. One request at a time, one timer and one listener per page, shared by every copy of the control; the request is forgotten when it settles. The answer is kept in `sessionStorage` under `specialist-agent-github` as `{ stars, forks, at }` ([local-state.md](local-state.md) R18): it shows at once on the next page of the tab and is used again without a request for at most 60 s. After a rate limit (403 or 429 with `X-RateLimit-Remaining: 0` or `Retry-After`) nothing is asked until the reset.
R4. Real numbers: the counts the answer gives show as they are, 0 included; there is no minimum and no label replaces a small number. A failure never changes a number: on a refused answer, a network error, bad JSON or a count that is not a whole number of 0 or more, the last good counts stay on screen (the live ones of this tab, else the build ones), and a failure is never stored as counts or shown as 0. With no count at all, only the link shows ("GitHub", or "Dar estrela no GitHub" in the band), never an empty box.
R5. Counts up to 999 show as they are; from 1,000, in the short form of the page language with one decimal: `1,2 mil` in Portuguese, `1.2k` in English. The link has no `aria-label`: its name comes from its content, so it starts with the words on screen ("GitHub", or "Dar estrela no GitHub" in the band) and a voice command that says them reaches it. After them, for screen readers only, it gives the whole numbers in the page language, with singular and plural, and says that it opens in a new tab: "GitHub: Specialist Agent, 1.234 estrelas e 56 forks. Abre numa nova aba." The visible counts are `aria-hidden`. In the compact link of the header row, where only the number shows, the word is for screen readers only and the whole name is also the tooltip.
R6. Where: in the header row from 1280 px wide, compact: the star and the star count, or the star and "GitHub" without a count; at the bottom of the menu, full width ([site-header.md](site-header.md) R4, R6); in the closing band of the home page, larger, with "Dar estrela no GitHub" (Star on GitHub) ([home-page.md](home-page.md) R25); and in the footer, under the slogan.
R7. Look: a pill in two parts, like a split button: the copper star and the word, then the counts in the mono font with tabular digits after a hairline. In the menu it takes the whole width. On hover the star tilts a little; not with reduce motion.

## Files
- `apps/web/src/features/layout/GitHubStars.tsx:16` — `GITHUB_SESSION_KEY`; `:19` — `countLabel` (R5); `:45` — `refreshCounts`, one request at a time (R3, R4); `:81` — `join`, the timer and the listeners (R3); `:115` — `GitHubStars` (R1, R4 to R6)
- `packages/core/src/github-counts.ts:116` — `askGitHubCounts`, when to ask, the last good counts and the wait after a limit (R3, R4)
- `apps/web/src/features/layout/GitHubStars.module.css` — the look (R7)
- `apps/web/src/lib/config.ts:104` — `githubRepo`, the repository and the build counts (R1, R2, R4)
- `scripts/data.mjs:40` — `PRODUCT_REPO`; `:43` — `repoStats` (R2)
- `apps/web/src/features/layout/Header.tsx:97` — in the row; `:130` — in the menu; `apps/web/src/features/home/CtaBand.tsx:21` — in the closing band; `apps/web/src/features/layout/Footer.tsx:27` — in the footer (R6)
- `apps/web/src/lib/i18n/texts/common.ts:92-98` — `gh.short`, `gh.star`, `gh.tail`, `gh.starsAria`, `gh.forksAria`

## Tests
- `apps/web/test/github-stars.test.tsx` — short counts in each language (R5); the build counts, the link, the new tab and the name from the words on it, read out (R1, R5); only the link without counts, never a 0 (R4); a 0 from the API shows 0 (R4); the request without `If-None-Match`, cookie or referrer, kept with its time and reused within the minute (R3); the kept answer shows at once on the next page (R3); a 403 keeps the build value or an earlier live value and stores no failure (R4); a rate limit asks nothing until the reset (R3); coming back to the tab after a minute asks again, within the minute it does not; every 5 minutes while visible and never while hidden (R3); every copy shares one request, one timer and one listener (R3); the compact link, its name and tooltip (R5, R6); English, singular and plural, and a live 0 (R4, R5)
- `packages/core/test/github-counts.test.ts` — the shared rules: real numbers, the last good counts after a failure, the minute without a request and the wait after a rate limit (R3, R4)
- `apps/web/test/data.test.ts` — `repoStats`: the counts without a token; null counts on the limit, on bad numbers and with no internet (R2)
- `apps/web/test/home.test.tsx` — the stars in the closing band (R6); `apps/web/test/site-header.test.tsx` — in the header row and in the menu (R6)
- No test of the look (R7) or of the header width where it leaves the row (R6): checked in the browser.

## Known failures
- The GitHub API allows 60 requests an hour per IP without a token, shared by every tab and every site on that IP. A build or a visitor past that limit gets no new count until the reset: the last good counts, or only the link, stay (R2 to R4).
