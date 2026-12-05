# Video suggestions

> Status: ready · Area: operations

## What it does

Every Tuesday, the "Sugerir vídeos" Action searches YouTube, through the YouTube Data API, for new videos about a share of the catalog items and posts them as a comment on the standing issue "Sugestões de vídeos" for the curation. It only suggests: it never edits `data/catalogo.json`, and nothing it finds reaches the site, the manager or the public catalog. A person checks each video with oEmbed and adds it by hand (`docs/PREVIEW.md`, "Creator videos").

## Rules

**Switch and key**
R1. The key comes from the repository secret `SA_YOUTUBE_API_KEY` (env of the same name) and goes only in the `x-goog-api-key` header: never in a URL, a log line, an error message or the comment. With an empty key the script prints "SA_YOUTUBE_API_KEY ausente: sugestões de vídeos desligadas", makes no YouTube request and exits with 0.
R2. The `suggest` job runs on "Run workflow", or on the schedule with `SA_AUTOMACAO=ligada` and `SA_VIDEOS=ligado` (`operations/gates-and-secrets.md` R1, R3a). The `cleanup` job has no gate (R17).

**Which items**
R3. Rotation without a state file: the eligible items are the `data/catalogo.json` items with fewer than `MAX_VIDEOS` (6) videos, sorted by `id`. `cycle = ceil(eligible / 24)` weeks (6 for 144 items). A run takes the eligible items whose index mod `cycle` equals `floor(now / 7 days) mod cycle`, at most 24.
R4. The search window is `publishedAfter = now − (cycle + 1) × 7 days`: one week of overlap, so an item that shifts slot when the eligible list changes is not missed. The repeats this brings are dropped by R8.
R5. "Run workflow" has two inputs, for a backfill: `items` (up to 24 comma-separated catalog ids, any item, in place of the rotation) and `since_days` (an integer from 1 to 365, in place of the window). An unknown id, more than 24 ids or a `since_days` out of range stops the run with exit 1 before any request.

**Search**
R6. Two calls per item to `search.list` (`GET https://youtube.googleapis.com/youtube/v3/search`) with `part=snippet`, `type=video`, `maxResults=10`, `order=relevance`, `safeSearch=moderate`, `videoEmbeddable=true` and `publishedAfter` (RFC 3339). The first uses `relevanceLanguage=pt` and `q = videoQuery ?? name`; the second uses `relevanceLanguage=en` and `q = videoQuery ?? en.name ?? name`.
R7. `videoQuery` is an optional curation-only item field (text, 3 to 80 characters; `operations/catalog-validation.md` R10) for an item whose name alone finds unrelated videos. The public catalog drops it (`core/catalog-format.md` R4).
R8. A result stays only when its title or description contains the query or the repository name (the part of `repo` after the `/`), ignoring case, with hyphens and underscores read as spaces and the HTML entities of the search snippet decoded. Skipped: a video id already in the item's `videos` (a YouTube link the core accepts, `videoPlatform`) and an id already in one of the robot's live comments (R14). A video shows once per comment, under the first item that found it.
R9. Then `videos.list` (`part=snippet,contentDetails,status`), one call per 50 ids, drops a video whose `contentDetails.duration` (ISO 8601) is under 60 s, whose `snippet.liveBroadcastContent` is not `none`, whose `status.privacyStatus` is not `public` or whose `status.embeddable` is false, and a video the call did not return.
R10. Up to 3 per item: the pt search first, then the en search, each in the API's order. The script computes no score of its own and never asks for `part=statistics`: the YouTube API Developer Policies forbid derived data or metrics (III.E.4.h) and changing search-result text (III.C.5).

**Quota**
R11. Since 2026-06-01, `search.list` has its own bucket of 100 calls a day at 1 unit per call; every other method shares 10,000 units a day; quotas reset at midnight Pacific Time, and invalid requests cost too. A run makes at most 48 search calls (a hard cap: a scheduled run plus one "Run workflow" fit in a day, 96 of 100) and at most 10 `videos.list` calls (10 of 10,000 units).
R12. A 403 `quotaExceeded` stops the searches and `videos.list`; what was found is posted with a note. A 400, 401 or 403 about the key (`keyInvalid`, `forbidden`, `accessNotConfigured` and the like) stops them too, since every next call would fail the same way. Any other error skips that call. The run exits with 1 only when every search it made failed, as in `operations/curation-and-discovery.md` R11.

**Output**
R13. One standing issue "Sugestões de vídeos" with the label `videos` (`gh label create --force`), opened when no open one exists. Its fixed body holds no API data.
R14. When there are suggestions, one comment with the marker `<!-- video-suggestions -->`: the date, the items covered, the quota used and "Fonte: YouTube (YouTube Data API)"; per item a heading with its name and id; per video a checklist line with the title and the channel title as the API gave them, `https://www.youtube.com/watch?v=<id>`, `https://www.youtube.com/channel/<channelId>`, the language (`snippet.defaultAudioLanguage` or `snippet.defaultLanguage`, otherwise the search language followed by `?`), the duration and the publish date; a closing line points to `docs/PREVIEW.md`. With no suggestion, no comment. The live comments are the robot's comments (author `github-actions[bot]`, with the marker) on any issue with the label `videos`.
R15. Titles and channel titles are written with numeric character references for the HTML and Markdown characters, and `@` as `&#64;`, so the comment carries no raw HTML and mentions nobody. A line break becomes a space.
R16. The logs show only counts, never titles. The run uploads no artifact and commits no file.

**Retention**
R17. The YouTube API Developer Policies (III.E.4.d) keep non-authorized API data at most 30 calendar days. The `cleanup` job deletes the robot's own marked comments older than 28 days on any issue with the label `videos`, open or closed (`DELETE /repos/{owner}/{repo}/issues/comments/{id}`, with `GITHUB_TOKEN` only). It runs on every schedule tick without the `SA_AUTOMACAO` gate, and first on "Run workflow", so the deletion goes on while the automation or `SA_VIDEOS` is off (`operations/gates-and-secrets.md` R4a).

**Action**
R18. "Sugerir vídeos" (`.github/workflows/video-suggestions.yml`): cron `29 11 * * 2` and "Run workflow" with the two inputs of R5; permissions `contents: read` and `issues: write`; `concurrency` group `video-suggestions`, which does not cancel a run in progress; Node 24; a 10-minute limit per job. `secrets.SA_YOUTUBE_API_KEY` goes only in the env of the search step, which has no GitHub token; the step that reads the live comments and the one that comments use `GITHUB_TOKEN`.
R19. The oEmbed check of `docs/PREVIEW.md` stays mandatory and stays the only source of `titulo`, `criador` and `canal`: no YouTube Data API data is ever stored in the catalog.

## Files

- `scripts/video-suggestions.mjs` — the script (`npm run video-suggestions`)
- `.github/workflows/video-suggestions.yml` — the Action
- `scripts/validate.mjs` — `videoQuery` (R7); `scripts/public-catalog.mjs` — dropped from the public catalog

## Tests

- `tests/test-video-suggestions.mjs` — with recorded answers in `tests/fixtures/youtube/` and a fake `fetch`, no network.

## Known failures

None.
