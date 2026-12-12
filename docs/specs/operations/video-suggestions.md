# Video suggestions

> Status: ready · Area: operations

## What it does

Every Tuesday, the "Suggest videos" Action searches YouTube, through the YouTube Data API, for new videos about a share of the catalog items and posts them as a comment on the standing issue "Video suggestions · Sugestões de vídeos" for the curation. It only suggests: it never edits `data/catalogo.json`, and nothing it finds reaches the site, the manager or the public catalog. A person checks each video with oEmbed and adds it by hand (`docs/PREVIEW.md`, "Creator videos").

## Rules

**Switch and key**
R1. The key comes from the repository secret `SA_YOUTUBE_API_KEY` (env of the same name) and goes only in the `x-goog-api-key` header: never in a URL, a log line, an error message or the comment. With an empty key the script prints "SA_YOUTUBE_API_KEY ausente: sugestões de vídeos desligadas", makes no YouTube request and exits with 0.
R2. The `suggest` job runs on "Run workflow", or on the schedule with `SA_AUTOMACAO=ligada` and `SA_VIDEOS=ligado` (`operations/gates-and-secrets.md` R1, R3a). The `cleanup` job has no gate (R17).

**Which items**
R3. Rotation without a state file: the eligible items are the `data/catalogo.json` items with fewer than `MAX_VIDEOS` (6) videos, sorted by `id`. `cycle = ceil(eligible / 24)` weeks (7 for the 146 items of 2026-12-12). A run takes the eligible items whose index mod `cycle` equals `floor(now / 7 days) mod cycle`, at most 24.
R4. The search window is `publishedAfter = now − (cycle + 1) × 7 days`: one week of overlap, so an item that shifts slot when the eligible list changes is not missed. The repeats this brings are dropped by R8 only while the earlier comment is live: the window (7 weeks for a 6-week cycle) reaches past a comment the cleanup already deleted (R17), so a video not taken then can be suggested again.
R5. "Run workflow" has two inputs, for a backfill: `items` (up to 24 comma-separated catalog ids, any item, in place of the rotation) and `since_days` (an integer from 1 to 365, in place of the window). An unknown id, more than 24 ids or a `since_days` out of range stops the run with exit 1 before any request.

**Search**
R6. Two calls per item to `search.list` (`GET https://youtube.googleapis.com/youtube/v3/search`) with `part=snippet`, `type=video`, `maxResults=10`, `order=relevance`, `safeSearch=moderate`, `videoEmbeddable=true` and `publishedAfter` (RFC 3339). The first uses `relevanceLanguage=pt` and `q = videoQuery ?? name`; the second uses `relevanceLanguage=en` and `q = videoQuery ?? en.name ?? name`.
R7. `videoQuery` is an optional curation-only item field (text, 3 to 80 characters; `operations/catalog-validation.md` R10) for an item whose name alone finds unrelated videos. The public catalog drops it (`core/catalog-format.md` R4).
R8. A result stays only when its title or description contains the query or the repository name (the part of `repo` after the `/`), ignoring case, with hyphens and underscores read as spaces and the HTML entities of the search snippet decoded. Skipped: a video id already in the item's `videos` (a YouTube link the core accepts, `videoPlatform`) and an id already in one of the robot's live comments (R14). A video shows once per comment, under the first item that found it.
R9. Then `videos.list` (`part=snippet,contentDetails,status`), one call per 50 ids, drops a video whose `contentDetails.duration` (ISO 8601) is under 60 s, whose `snippet.liveBroadcastContent` is not `none`, whose `status.privacyStatus` is not `public` or whose `status.embeddable` is false, and a video the call did not return.
R10. Up to 3 per item: the pt search first, then the en search, each in the API's order. The script computes no score of its own and never asks for `part=statistics`: the YouTube API Developer Policies forbid derived data or metrics (III.E.4.h) and changing search-result text (III.C.5).

**Quota**
R11. Since 2026-06-01, `search.list` has its own bucket of 100 calls a day at 1 unit per call; every other method shares 10,000 units a day; quotas reset at midnight Pacific Time, and invalid requests cost too. A run makes at most 48 search calls (a hard cap: a scheduled run plus one "Run workflow" fit in a day, 96 of 100) and at most 10 `videos.list` calls (10 of 10,000 units).
R12. A 403 `quotaExceeded` of `search.list` stops the searches; `videos.list`, in the other bucket, still checks what was found, which is posted with a note. A `quotaExceeded` of `videos.list` stops its own calls. A 400, 401 or 403 about the key (`keyInvalid`, `API_KEY_INVALID`, `forbidden`, `accessNotConfigured` and the like) stops both, since every next call would fail the same way. Any other error skips that call. The run exits with 1 only when every search it made failed, as in `operations/curation-and-discovery.md` R11.

**Output**
R13. One standing issue "Video suggestions · Sugestões de vídeos" with the label `videos`, found by that title or its old one, "Sugestões de vídeos" (which gets the new title), and opened only when no open one exists (`scripts/github.mjs standing-issue videos`, `github-surfaces.md` R4). Its fixed body, English then Portuguese, holds no API data.
R14. When there are suggestions, one comment with the marker `<!-- video-suggestions -->`: the date, the items covered, the quota used and "Fonte: YouTube (YouTube Data API)"; per item a heading with its name and id; per video a checklist line with the title and the channel title as the API gave them, `https://www.youtube.com/watch?v=<id>`, `https://www.youtube.com/channel/<channelId>`, the language (`snippet.defaultAudioLanguage` or `snippet.defaultLanguage`, otherwise the search language followed by `?`), the duration and the publish date; a closing line points to `docs/PREVIEW.md`. With no suggestion, no comment. The live comments are the robot's comments (author `github-actions[bot]`, with the marker) on any issue with the label `videos`.
R15. Titles and channel titles are written with numeric character references for the HTML and Markdown characters, and `@` as `&#64;`, so the comment carries no raw HTML and mentions nobody. A line break becomes a space.
R15a. The comment stays under 60,000 characters (GitHub refuses one over 65,536, and the references of R15 make a title up to six times longer): past that, whole items are left out from the end, with a note that lists their ids; a title or channel title is never cut (Developer Policies III.C.5). The quota line and the closing line are in Portuguese and English, and so is the issue body, oEmbed instruction included.
R16. The logs show only counts, never titles. The run uploads no artifact and commits no file.

**Retention**
R17. The YouTube API Developer Policies (III.E.4.d) keep non-authorized API data at most 30 calendar days. The `cleanup` job deletes the robot's own marked comments older than 28 days on any issue with the label `videos`, open or closed (`DELETE /repos/{owner}/{repo}/issues/comments/{id}`, with `GITHUB_TOKEN` only). It runs every day on its own cron (`17 3 * * *`), on the weekly tick and first on "Run workflow", without the `SA_AUTOMACAO` gate, so the deletion goes on while the automation or `SA_VIDEOS` is off (`operations/gates-and-secrets.md` R4a). With a daily run, a comment is gone by day 29 (`KEEP_DAYS` 28 + `CLEANUP_EVERY_DAYS` 1 ≤ 30), whenever it was posted.

**Action**
R18. "Suggest videos" (`.github/workflows/video-suggestions.yml`): crons `29 11 * * 2` (weekly: cleanup, then suggestions) and `17 3 * * *` (daily: cleanup only; the `suggest` job checks `github.event.schedule`) and "Run workflow" with the two inputs of R5; permissions `contents: read` and `issues: write`; `concurrency` group `video-suggestions`, which does not cancel a run in progress; Node 24; a 10-minute limit per job. The `suggest` job runs after the cleanup with `!cancelled()`: a failed cleanup does not hold it, a cancelled run does. `secrets.SA_YOUTUBE_API_KEY` goes only in the env of the search step, which has no GitHub token: both checkouts use `persist-credentials: false`, so no token sits in `.git/config`; the step that reads the live comments and the one that comments use `GITHUB_TOKEN`.
R19. The oEmbed check of `docs/PREVIEW.md` stays mandatory and stays the only source of `titulo`, `criador` and `canal`: no YouTube Data API data is ever stored in the catalog.

## Files

- `scripts/video-suggestions.mjs` (`npm run video-suggestions`): modes `cleanup`, `live`, `search` and `issue-body`
- `scripts/video-suggestions.mjs:50` — `eligibleItems`; `:53` — `rotation`; `:79` — `planRun` (R3 to R5)
- `scripts/video-suggestions.mjs:91` — `queriesFor`; `:99` — `searchUrl`; `:118` — `isRelevant`; `:133` — `keepVideo`; `:142` — `existingIds` (R6 to R10)
- `scripts/video-suggestions.mjs:205` — `runSuggestions`: the caps, the quota stop and the exit code (R1, R11, R12)
- `scripts/video-suggestions.mjs:292` — `escapeText`; `:316` — `commentBody`; `:355` — `issueBody` (R13 to R15a)
- `scripts/video-suggestions.mjs:154` — `liveIdsFrom`; `:161` — `expiredComments`; `:400` — `runCleanup` (R14, R17)
- `.github/workflows/video-suggestions.yml:32` — the `cleanup` job; `:48` — the gate of the `suggest` job; `:64` — the key in the search step only (R2, R17, R18)
- `scripts/validate.mjs:196` — `validateVideoQuery`; `scripts/public-catalog.mjs:48` — `videoQuery` dropped (R7)

## Tests

- `tests/test-video-suggestions.mjs`, with the YouTube Data API v3 answers in `tests/fixtures/youtube/` (search in pt and en, `videos.list`, 403 `quotaExceeded`, 400 key not valid) and a fake `fetch`, no network: the rotation covers every eligible item once in 6 weeks with the window of one extra week (R3, R4); the inputs and a bad input stopping before any request (R5); the search parameters, pt and en, `videoQuery` first and no `statistics` (R6, R7); existing and live ids skipped, the relevance filter, short, live, private and non-embeddable videos dropped, 3 per item with pt first (R8 to R10); the 48-search cap (R11); the quota stop with the note and `videos.list` still checking, exit 1 only when every search fails (R12); an empty key with no request and exit 0, the key only in the header and never in a URL, a log line or the comment (R1); the comment and its escaping, no mention and no raw HTML, and the issue body without API data, with the oEmbed instruction in both languages (R13 to R15); worst-case titles for 24 items kept under 60,000 characters by leaving whole items out with a note, no title cut (R15a); logs with counts only (R16); the cleanup deleting only the robot's marked comments older than 28 days, and `KEEP_DAYS` + `CLEANUP_EVERY_DAYS` ≤ 30 with a daily cron in the workflow (R17); `videoQuery` validated and absent from the public catalog (R7).
- `tests/test-workflows.mjs` — the two crons, inputs, permissions, concurrency, Node and limits of the Action; the `suggest` gate with both variables, only on the weekly tick, with `!cancelled()`; the ungated `cleanup` on both ticks that runs only the cleanup with `GITHUB_TOKEN`; `persist-credentials: false` on both checkouts and the key in the env of the search step only, which has no GitHub token; nothing committed or uploaded (R2, R16 to R18).
- No test for what GitHub and YouTube really do on the runner (the label, the issue, the comment and the deletion): the fixtures follow the documented answers, and the workflow is read as text.

## Known failures

- The relevance filter only reads text: a video that names the tool without showing it still comes, and the person decides by the rules of `docs/PREVIEW.md`.
- When the eligible list changes size enough to change `cycle` (for example from 144 to 145 items, 6 to 7 weeks), the slots move; an item can wait up to almost two cycles, and the one week of overlap (R4) then does not cover the whole gap. A `since_days` backfill covers it.
- The deletion after 28 days only happens while the workflow runs: GitHub turns off the schedule of a public repository after 60 days without activity, and it can delay or drop a scheduled run under load (two dropped daily ticks in a row take a comment past 30 days). A person who quotes a robot comment copies its data where the cleanup does not look.
- A video the curation did not take comes back once its comment is deleted, if the item's next window still reaches its publish date (R4): with a 6-week cycle the window is 7 weeks and the comment lives 4, so the same video can show up twice.
- Until `SA_AUTOMACAO` exists, only "Run workflow" posts suggestions; the cleanup runs every day anyway (`operations/gates-and-secrets.md` R4a).
