# GitHub counts

> Status: ready · Area: core

## What it does
The shared rules for the live star and fork counts of a GitHub repository: read the public API answer, decide when to ask, keep the last good counts after a failure and wait after a rate limit. The site's counter uses them ([../site/github-stars.md](../site/github-stars.md)); the manager window shows the build counts of the app feed ([../manager/community.md](../manager/community.md) R10, R11) and will reuse these rules from the agent for live counts. The rule for a count (`wholeCount`) is the one of `packages/core/src/github-repo.ts`, shared with the build counts. The helper touches no page: the caller passes in `fetch`, the clock and the storage.

## Rules
R1. Real numbers: a count is the API's `stargazers_count` or `forks_count` when it is a whole number of 0 or more, 0 included. There is no minimum, and no label replaces a small number. Any other value (negative, a fraction, a string, missing) is no count. An answer with neither count is a failure.
R2. A failure never changes a number. On a refused answer (403, 429 or any other non-2xx), a network error, bad JSON or an answer with no count, the result is the last good counts and nothing new is stored as counts. A good answer with only one count keeps the last good value of the other one.
R3. The entry kept in the storage is `{ stars, forks, at }`: the last good counts and when they came (milliseconds). After a rate limit it also has `waitUntil` (R5). An entry without a valid `at` (an older format, a broken value) holds no fresh answer.
R4. When to ask: never before `waitUntil`; not within 60 s of `at` (`GITHUB_COUNTS_FRESH_MS`), when the stored counts are used without a request; otherwise ask. A clock earlier than `at` asks.
R5. Rate limit: on a 403 or 429 with a `Retry-After` header, wait that many seconds (or until that HTTP date); with `X-RateLimit-Remaining: 0`, wait until `X-RateLimit-Reset` (epoch seconds). Without a valid time, wait 60 s. The wait is at most one hour, and is kept in the same entry with the last good counts. A wait that is already over is not stored.
R6. The request is a plain `GET https://api.github.com/repos/<owner>/<name>` with the default cache mode, no cookie (`credentials: 'omit'`), no referrer (`referrerPolicy: 'no-referrer'`) and only the `accept: application/vnd.github+json` header. It sends no `If-None-Match`: without a token a 304 counts against the limit of 60 requests an hour, and a hand-set `If-None-Match` adds a preflight and stops the browser cache, while GitHub answers with `Cache-Control: public, max-age=60`.
R7. The refresh rhythm lives here too, for every caller: every 5 minutes (`GITHUB_COUNTS_EVERY_MS`) while the page is visible.

## Files
- `packages/core/src/github-counts.ts:11` — `GITHUB_COUNTS_FRESH_MS`; `:13` — `GITHUB_COUNTS_EVERY_MS` (R4, R7)
- `packages/core/src/github-counts.ts:38` — `wholeCount`; `:41` — `parseRepoCounts` (R1)
- `packages/core/src/github-counts.ts:48` — `mergeCounts` (R2)
- `packages/core/src/github-counts.ts:65` — `readCountsEntry` (R3)
- `packages/core/src/github-counts.ts:80` — `shouldAskGitHub` (R4)
- `packages/core/src/github-counts.ts:88` — `rateLimitWait` (R5)
- `packages/core/src/github-counts.ts:118` — `askGitHubCounts`, the request and the stored entry (R2, R3, R5, R6)

## Tests
- `packages/core/test/github-counts.test.ts` — 0 kept; negatives, fractions and strings refused (R1); a failure keeps the last good counts and stores none (R2); an older entry asks (R3); within 60 s nothing is asked, after 60 s it asks (R4); a rate limit waits until the reset or the `Retry-After` time, at most an hour (R5); the request without `If-None-Match`, cookie or referrer (R6)

## Known failures
None.
