# GitHub stars

> Status: ready · Area: site

## What it does
A link to the product repository on GitHub with its star and fork counts, in the header, the menu, the closing band of the home page and the footer. It invites a star with no script, cookie or token from GitHub.

## Rules
R1. The repository is `Howlks/specialist-gerenciador` (`repo` in `catalog/repo.json`; a value that is not `owner/name` falls back to it). The link opens `https://github.com/<repo>` in a new tab, with `rel="noopener noreferrer"`.
R2. The counts come from the build: the data step asks the public GitHub API without a token and writes `catalog/repo.json` with `repo`, `stars` and `forks` ([../operations/data-pipeline.md](../operations/data-pipeline.md) R23). With no internet, on the API limit or on any error, the counts are `null` and the build goes on.
R3. In the browser, the control asks `https://api.github.com/repos/<repo>` once per browser tab (`sessionStorage` lives in one tab, so a new tab or window asks again), with no cookie (`credentials: 'omit'`) and no referrer; every copy on the page shares that one request. The answer is kept in `sessionStorage` under `specialist-agent-github`, and a failed one too (as unknown counts), so the tab does not ask again ([local-state.md](local-state.md) R18). Fresher counts replace the build ones; an unknown count keeps the build one.
R4. A count that is not a whole number of 0 or more is unknown. With no count, only the link shows ("GitHub", or "Dar estrela no GitHub" in the band), never a 0 or an empty box.
R5. Counts up to 999 show as they are; from 1,000, in the short form of the page language with one decimal: `1,2 mil` in Portuguese, `1.2k` in English. The link has no `aria-label`: its name comes from its content, so it starts with the words on screen ("GitHub", or "Dar estrela no GitHub" in the band) and a voice command that says them reaches it. After them, for screen readers only, it gives the whole numbers in the page language, with singular and plural, and says that it opens in a new tab: "GitHub: Specialist Agent, 1.234 estrelas e 56 forks. Abre numa nova aba." The visible counts are `aria-hidden`. In the compact link of the header row, where only the number shows, the word is for screen readers only and the whole name is also the tooltip.
R6. Where: in the header row from 1280 px wide, compact: the star and the star count, or the star and "GitHub" without a count; at the bottom of the menu, full width ([site-header.md](site-header.md) R4, R6); in the closing band of the home page, larger, with "Dar estrela no GitHub" (Star on GitHub) ([home-page.md](home-page.md) R25); and in the footer, under the slogan.
R7. Look: a pill in two parts, like a split button: the copper star and the word, then the counts in the mono font with tabular digits after a hairline. In the menu it takes the whole width. On hover the star tilts a little; not with reduce motion.

## Files
- `apps/web/src/features/layout/GitHubStars.tsx:13` — `GITHUB_SESSION_KEY`; `:21` — `countLabel` (R5); `:46` — `refreshCounts`, one request per tab (R3); `:71` — `GitHubStars` (R1, R4 to R6)
- `apps/web/src/features/layout/GitHubStars.module.css` — the look (R7)
- `apps/web/src/lib/config.ts:104` — `githubRepo`, the repository and the build counts (R1, R2, R4)
- `scripts/data.mjs:41` — `PRODUCT_REPO`; `:44` — `repoStats` (R2)
- `apps/web/src/features/layout/Header.tsx:97` — in the row; `:130` — in the menu; `apps/web/src/features/home/CtaBand.tsx:21` — in the closing band; `apps/web/src/features/layout/Footer.tsx:27` — in the footer (R6)
- `apps/web/src/lib/i18n/texts/common.ts:92-98` — `gh.short`, `gh.star`, `gh.tail`, `gh.starsAria`, `gh.forksAria`

## Tests
- `apps/web/test/github-stars.test.tsx` — short counts in each language (R5); the build counts, the link, the new tab and the name from the words on it, read out (R1, R5); only the link without counts (R4); one request per tab with no cookie or referrer, kept; a refused or failed request kept as unknown (R3); fresher counts replace the build ones and every copy shares one request (R3); the compact link, its name and tooltip (R5, R6); English, singular and plural (R5)
- `apps/web/test/data.test.ts` — `repoStats`: the counts without a token; null counts on the limit, on bad numbers and with no internet (R2)
- `apps/web/test/home.test.tsx` — the stars in the closing band (R6); `apps/web/test/site-header.test.tsx` — in the header row and in the menu (R6)
- No test of the look (R7) or of the header width where it leaves the row (R6): checked in the browser.

## Known failures
- The GitHub API allows 60 requests an hour per IP without a token. A build or a visitor past that limit gets no new count: the build ones, or only the link, stay (R2 to R4).
