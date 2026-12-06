# GitHub counts

> Status: ready · Area: core

## What it does
The shared rules for the live star and fork counts of a GitHub repository: read the public API answer, decide when to ask, keep the last good counts after a failure and wait after a rate limit. The site's counter uses them ([../site/github-stars.md](../site/github-stars.md)) from the browser. The manager window cannot reach GitHub (`connect-src 'self'`), so the local agent uses them for it ([../manager/community.md](../manager/community.md) R14, R15): the window asks the agent on the same rhythm (R7), and the agent asks GitHub with these rules, keeping the entry in memory for every window. The rule for a count (`wholeCount`) is the one of `packages/core/src/github-repo.ts`, shared with the build counts. The helper touches no page: the caller passes in `fetch`, the clock and the storage.

## Rules
R1. Real numbers: a count is the API's `stargazers_count` or `forks_count` when it is a whole number of 0 or more, 0 included. There is no minimum, and no label replaces a small number. Any other value (negative, a fraction, a string, missing) is no count. An answer with neither count is a failure.
R2. A failure never changes a number. On a refused answer (403, 429 or any other non-2xx), a network error, bad JSON or an answer with no count, the result is the last good counts and nothing new is stored as counts: only the time of the try (`triedAt`, R3, R4). A good answer with only one count keeps the last good value of the other one.
R3. The entry kept in the storage is `{ stars, forks, at }`: the last good counts and when they came (milliseconds). After a rate limit it also has `waitUntil` (R5). After a failure it also has `triedAt`, when the failed request was sent; a good answer stores none. An entry without a valid `at` (an older format, a broken value) holds no fresh answer.
R4. When to ask: never before `waitUntil`; not within 60 s of `at` (`GITHUB_COUNTS_FRESH_MS`), when the stored counts are used without a request; not within 60 s of `triedAt` either, so a failure (a 5xx, a 404, a network error, a time limit) is not followed by a new request at every call, and the caller sends at most one request a minute, good or failed; otherwise ask. A clock earlier than `at` or `triedAt` asks.
R5. Rate limit: on a 403 or 429 with a `Retry-After` header, wait that many seconds (or until that HTTP date); with `X-RateLimit-Remaining: 0`, wait until `X-RateLimit-Reset` (epoch seconds). Without a valid time, wait 60 s. The wait is at most one hour, and is kept in the same entry with the last good counts. A wait that is already over is not stored.
R6. The request is a plain `GET https://api.github.com/repos/<owner>/<name>` with the default cache mode, no cookie (`credentials: 'omit'`), no referrer (`referrerPolicy: 'no-referrer'`) and only the `accept: application/vnd.github+json` header. It sends no `If-None-Match`: without a token a 304 counts against the limit of 60 requests an hour, and a hand-set `If-None-Match` adds a preflight and stops the browser cache, while GitHub answers with `Cache-Control: public, max-age=60`.
R7. The refresh rhythm lives here too, for every caller: every 5 minutes (`GITHUB_COUNTS_EVERY_MS`) while the page is visible.
R8. The storage is the caller's: the site keeps the entry in the tab (`sessionStorage` and the page's memory); the manager agent keeps it in its own memory, one entry per repository, shared by every window, and gives the request a 15 s time limit (a slower answer is a failure, R2).

## Files
- `packages/core/src/github-counts.ts:11` — `GITHUB_COUNTS_FRESH_MS`; `:13` — `GITHUB_COUNTS_EVERY_MS` (R4, R7)
- `packages/core/src/github-counts.ts:40` — `wholeCount`; `:43` — `parseRepoCounts` (R1)
- `packages/core/src/github-counts.ts:50` — `mergeCounts` (R2)
- `packages/core/src/github-counts.ts:67` — `readCountsEntry` (R3)
- `packages/core/src/github-counts.ts:87` — `shouldAskGitHub` (R4)
- `packages/core/src/github-counts.ts:95` — `rateLimitWait` (R5)
- `packages/core/src/github-counts.ts:125` — `askGitHubCounts`, the request and the stored entry (R2, R3, R5, R6)
- `apps/web/src/features/layout/GitHubStars.tsx` — the site's caller: the tab's storage and the rhythm (R7, R8)
- `apps/manager/src/agent/github-counts.ts` — the manager agent's caller: memory per repository, one shared request, the 15 s limit (R8)
- `apps/manager/src/interface/src/features/shell/github-live.ts` — the manager window's rhythm, asking the agent (R7)

## Tests
- `packages/core/test/github-counts.test.ts` — 0 kept; negatives, fractions and strings refused (R1); a failure keeps the last good counts and stores only the time of the try (R2); an older entry asks (R3); within 60 s nothing is asked, after 60 s it asks; "within 60 s of a failed try nothing is asked" (R4); a rate limit waits until the reset or the `Retry-After` time, at most an hour (R5); the request without `If-None-Match`, cookie or referrer (R6)
- `apps/manager/tests/agent/github-counts.test.ts` — the agent with a fake fetch and clock: 0 kept (R1), a failure keeps the last good counts (R2), one request a minute, a failed one included (R4), the rate-limit waits (R5), the plain request with a time limit, a hung request ending as a failure (R6, R8), several windows sharing one request (R8)
- `apps/manager/tests/interface/github-live.test.tsx` — the window's rhythm with fake timers: on focus, when visible and every 5 minutes, never while hidden (R7)

## Known failures
None.
