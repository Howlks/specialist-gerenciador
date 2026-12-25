# Community in the window

> Status: ready · Area: manager

## What it does

The window reflects the community. The agent downloads the approved community packs from the site (`<site>/community.json`, `operations/community-showcase.md` R22) with the same freshness rules as the feed. Discover shows them in "Da comunidade" (From the community), next to "Em alta esta semana" (Trending this week), the items with the biggest weekly star gain. The sidebar links to the community page and to the product repository on GitHub, with its star and fork counts: the feed's first, then the live ones the agent asks GitHub's public API for, so a new or removed star shows by itself while the window is open. The window itself never asks GitHub for anything: it asks the agent.

## Rules

**Download**
R1. The agent fetches `<catalog site>/community.json` only when that site is https, in the same round as the catalog and the feed, right after the feed (`catalog-and-feed.md` R5): on start and once a day. `SA_NO_NET` turns it off, and without `site` in the catalog nothing is fetched. Up to 15 s for each try (`../core/download-retry.md` R6); a body over 1 MB is refused, counted in bytes while it is read (the core's `readLimited`), so a body without a size is not read past the limit.
R2. A downloaded file is accepted only with `version: 1` and a `generatedAt` greater than the current one and not more than 24 h in the future. Its packs go through the core check (`readCommunityFeed`, the same rule as `readCommunityPacks`, `operations/community-showcase.md` R21): a pack without a title (a blank one counts as none), without a `https://github.com/` address or without an item is dropped, an invalid login or avatar becomes empty. Then it overwrites the cache (`~/.specialist-agent/community.json`) and the window receives the `community` event.
R3. On start: the cached file when it passes the same check and its `generatedAt` is readable and not more than 24 h in the future; otherwise the bundled one, which is empty (`{ version: 1, generatedAt: '', packs: [] }`). A broken or future cache is dropped, so it never blocks the next download.
R4. When the site cannot be reached (HTTP error, no network, timeout, invalid JSON), the agent keeps what it has, without a warning and without a log line, and tries again the next day.

**Discover**
R5. "Da comunidade" (From the community) shows the packs of the feed in the order of the file, up to 6. Before showing, the window runs the same core check against its own catalog: ids that are not in it are dropped and a pack left with no item is hidden. With no pack left, the section is hidden.
R6. A community pack card is read-only: title, the author's login (`@login`, nothing when it is empty), the items with their catalog name and their catalog security seal ("Analisado", "Código não lido", "Revise antes" or "Risco"; a community pack has no seal of its own, `operations/community-showcase.md` R20), the "Uso avançado" (Advanced use) tag when an item is for advanced use, the "Um item deste pack não passou na análise de segurança." (One item in this pack did not pass the security analysis.) mark when an item has the `risk` seal, the progress (installed of total) and a "Ver no GitHub" (See on GitHub) link to the pack's issue, which opens in the system browser. No avatar image: it would be a request to another site.
R7. "Instalar o que falta (n)" (Install what's missing (n)) opens the usual install plan with the items that are not installed (`install-plan-and-advanced-use.md`): nothing runs before the window confirmation, and an item at risk or for advanced use asks for the warnings to be accepted. With every item installed, the card shows "Pack completo" (Pack complete). Clicking an item opens its drawer.
R8. "Em alta esta semana" (Trending this week) shows up to 6 items with a weekly star gain greater than 0 (the catalog's `trending`, `core/catalog-format.md` R22), in the order of the core's `trending` sort (`core/filters-and-search.md` R4). Each card has the name, "+N estrelas na semana" (+N stars this week), the type, the security seal and "Instalar" (Install) or "Instalado" (Installed); "Instalar" opens the plan and clicking the card opens the drawer. With no item with a gain, the section is hidden. The same order stays available in the order list of the bar (`discover-screen.md` R2). In both sections the card titles are headings one level below the section title (h3 under h2).
R9. Both sections show above the list only while no filter or search is active, so a filtered list is never pushed down.

**Links**
R10. The sidebar foot has a "Comunidade" (Community) link to `<site>/community` and a "GitHub" link to `https://github.com/<repo>`, both opened in the system browser (`catalog-and-feed.md` R13). `<repo>` is the feed's `github.repo`, or `Howlks/specialist-gerenciador` (the core's `PRODUCT_REPO`) when it is missing or not `owner/name`.
R11. The GitHub link shows the star and fork counts in the short form of the window language, with the singular for one ("1 fork"): each one is the live count (R14, R15) when the window has one, else the one of the feed's `github` (`operations/data-pipeline.md` R7). The data build, the agent's feed filter and the window read the feed counts with one core rule (`readGithubCounts`): `repo` only as `owner/name`, and a count that is not a whole number of 0 or more is unknown and is not shown. A real 0 shows as 0 (`core/github-counts.md` R1); with no count at all, only "GitHub" shows, never a 0 in place of an unknown count. Its name for screen readers gives the whole numbers.
R12. The window never calls `api.github.com` or any other outside address for the community or the counts: they come only from the agent (`connect-src 'self'`, `local-server.md`), and the avatars are not loaded.

**Demo**
R13. The demo has three sample community packs (one partly installed, one for advanced use, one with items marked "Revise antes") and a weekly gain on some catalog items, and GitHub counts in its feed, so both sections show (`demo-and-preview.md` R2). The demo has no agent: its `githubCounts` answers `null`, so the feed's sample counts stay.

**Live counts**
R14. The window asks the agent for the live counts with the `githubCounts` call (no argument, no window key, `window-confirmation.md` R7): when it opens visible, when it gets the focus or becomes visible again, and every 5 minutes while it is visible (`GITHUB_COUNTS_EVERY_MS`, `core/github-counts.md` R7). While the window is hidden or minimized the timer is stopped and nothing is asked, so the agent asks GitHub only while a window is in view. One call at a time per window. An answer with counts replaces the shown ones, each count falling back to the last good live one; a refused call, an error or an answer of `null` changes no number: the last good live counts stay, else the feed's.
R15. The agent answers `githubCounts` with the core's `askGitHubCounts` (`core/github-counts.md`): a plain `GET https://api.github.com/repos/<repo>` with no token, no cookie and no `If-None-Match`, `<repo>` as in R10. It keeps the entry in memory, per repository, for every window: within 60 s of its last request, good or failed, and during the wait after a rate limit it answers the stored counts without a request, so it sends at most one request a minute, a failure keeps the last good counts, and the calls of several windows at the same time share one request. A request that takes more than 15 s is a failure. With `SA_NO_NET` (or without `fetch`) it asks nothing and answers the stored counts, or `null`. Only these two public numbers come back; the window learns nothing else about the repository.
R16. The privacy page's part about the desktop app (`site/legal-pages.md` R7) says that the agent asks GitHub's public API for the two public numbers of the product repository while the window is open, with no cookie and no token.

## Files

- `apps/manager/src/agent/community.ts` — `loadCommunity` (R3), `refreshCommunity` (R1, R2, R4)
- `apps/manager/src/agent/controller.ts:465` — `refreshCommunity`, the community in the fetch round right after the feed (R1)
- `apps/manager/src/agent/env.ts:71` — `communityCache`
- `packages/core/src/community.ts` — `readCommunityFeed` (R2, R5)
- `packages/core/src/github-repo.ts` — `PRODUCT_REPO`, `readGithubCounts` (R10, R11)
- `packages/core/src/catalog.ts` — `readLimited`, the byte-counted read (R1)
- `apps/manager/src/interface/src/features/discover/Community.tsx` — "Da comunidade" and "Em alta esta semana" (R5 to R9)
- `apps/manager/src/interface/src/features/shell/SideFoot.tsx` — "Comunidade" and "GitHub" links, `useLiveCounts` (R10, R11, R14)
- `apps/manager/src/interface/src/features/shell/github-live.ts` — `watchGitHubCounts`: when the window asks the agent (R14)
- `apps/manager/src/agent/github-counts.ts` — `createGitHubCounts`: the agent's request, its memory and time limit (R15)
- `apps/manager/src/agent/rpc.ts` — `githubCounts`, the call without a key, for the feed repository (R14, R15)
- `apps/manager/src/shared/api.ts` — `githubCounts` in the window contract (R14)
- `apps/web/src/features/legal/app.ts` — the desktop app part of the privacy page and the terms (R16)
- `apps/manager/src/interface/src/api/demo/data.ts` — `demoCommunity`, `DEMO_TRENDING` (R13)
- `apps/manager/src/interface/src/api/demo/index.ts` — `githubCounts` answers `null` (R13)

## Tests

- `apps/manager/tests/agent/community.test.ts` — only a newer `generatedAt` replaces the cache, a future one and a body that is not a version 1 feed are refused, the core check drops a pack with an outside link, the cache is read back and a broken or future cache is dropped, the site without https is not fetched, "the 1 MB limit counts bytes while reading" (R1 to R4); "the round asks for app.json and then community.json; only a newer file sends the event and reaches boot" and "SA_NO_NET: the round fetches nothing" (R1 to R3)
- `apps/manager/tests/interface/community.test.tsx` — the community cards with author, seals and the risk mark, a pack with only unknown items hidden, "Instalar o que falta" opening the plan with only the missing items, the trending section and its order, both sections hidden with a filter, the `community` event updating the screen, the trending cards as h3 under the section h2, the GitHub link with counts and without them, one fork in the singular, the Community link, and no outside request from the window (R5 to R13)
- `packages/core/test/community.test.ts` — `readCommunityFeed`, and "a blank title counts as no title" (R2)
- `packages/core/test/github-repo.test.ts` — `readGithubCounts`: an `owner/name` repo with whole counts, any other count as null, any other repo refused (R10, R11)
- `apps/manager/tests/agent/github-counts.test.ts` — with a fake fetch and clock: "a real 0 is kept", the plain GET with no cookie, referrer, `If-None-Match` or token and with a time limit, "at most one request a minute", "a failed request is not followed by another one within the minute", "several windows asking at the same time share one request", "a failure keeps the last good counts", "a hung request ends at the 15 s limit as a failure", "a rate limit waits until X-RateLimit-Reset", "a 429 with Retry-After waits that many seconds", `SA_NO_NET` asks nothing (R15); `githubCounts` runs without the window key, for the feed repository, and the window cannot name another one; "SA_NO_NET in the environment: the call asks nothing" (R14, R15)
- `apps/manager/tests/interface/github-live.test.tsx` — with fake timers: asks on start, on focus, when visible again and every 5 minutes, never while hidden; opened hidden asks nothing; one call at a time; 0 shown and a failure or `null` changing no number (R14); the sidebar link with live counts, a real 0 included, the feed counts after a failed call, and no request from the window itself; "with the real HTTP API, the sidebar asks only the agent's githubCounts address" (R11, R12)
- `apps/web/test/legal.test.ts` — "privacy shows the responsible party and covers the desktop app": `community.json` and the GitHub API sentence, with no cookie and no token, in both languages (R16)

## Known failures

- Until the first weekly stats run with `weekGain` (`operations/stats-update.md`), no catalog item has `trending`, so "Em alta esta semana" stays hidden in the real app; only the demo shows it.
- The live counts live in the agent's memory: after the agent restarts, the first window asks GitHub again, and until the first good answer the window shows the feed counts, as fresh as the last data build.
- A window that is covered by another one but not minimized still counts as visible for the browser, so it keeps asking every 5 minutes; the agent still sends at most one request a minute.
- Every focus asks the agent, and the agent asks GitHub when its last request is more than a minute old. Someone who switches windows at least once a minute for an hour can use up to 60 requests in that hour, the whole limit GitHub gives an address without a token. That limit is shared with the agent's "what's new" release notes (`versions.ts`, `rollback-skip-whats-new.md`) and with the site's counter on the same address: until the reset, those fall back to their links and the counts stay as they were (the last good ones, else the feed's).
- In a window 760 px wide or narrower the sidebar foot is hidden but still on the page, so the window keeps asking for counts it does not show (see the next item).
- In a window 760 px wide or narrower the sidebar foot is hidden (`Sidebar.module.css`), as it already was for "Apoiar" (Support) and "Site": the "Comunidade" and "GitHub" links and the counts cannot be reached there until the narrow layout gets a place for them.
