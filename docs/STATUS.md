# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slice in progress is the open pull request that is not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Its description holds the slice brief and the handoff. There is one at most.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Weekly newsletter, the feed `/newsletter.xml` with the 20 newest issues (`specs/site/newsletter.md` R10).
2. Weekly newsletter, each draft compares from the commit the draft before read, so no change falls between two weeks (`specs/operations/weekly-newsletter.md` R14).
3. Weekly newsletter, the curator is told when a draft is saved (`specs/operations/weekly-newsletter.md` R13).
4. Module context: an `AGENTS.md` in each of the six modules, the context budget test, `docs/ARCHITECTURE.md` cut down to the map, the spec index generator in `scripts/` (R10 to R13).
5. Security, phase 2: what stayed out of 3.10.0 (`specs/planned/security-phase-2.md`).
6. Weekly health report (R24).
7. Pack cover in the manager's Packs screen (`specs/site/pack-cover.md` R8).
8. The cover drawing script and its part list in the repository, so a new pack gets its cover in the same pull request (`specs/site/pack-cover.md`, known failures).
9. Module boundaries, the listed exceptions: a public path for the test helpers of the core, so the 15 imports by path from the tests of the manager and of the terminal leave the list (R3, R7).
10. Numbers dashboard, the site serves the file at `/numbers.json` (`specs/operations/numbers-dashboard.md` R9).

## Parked

Not in the queue until the line says what unblocks it.

- Guides "how it works and what changes on your computer" (`specs/planned/guides-and-tips.md`): started on a local branch, not pushed. Unblocks when it reaches the top of the build order.
- Advisor, library side (`specialist-context`): started locally, not pushed. Same.
- "Discover in one place" (Explore, Packs and Community as one feed): a proposal with no spec. Unblocks with an owner decision.
- Discord notifications (`specs/planned/discord-notifications.md`): waits for the webhook secret.
- Drive share on the site (`specs/site/drive-share.md`): waits for the Picker key.
- English names, the remaining phases (`specs/planned/english-names.md`): wait for owner decisions.

## Delivered

Newest first, ten at most; older ones are in Releases. `date · slice · pull request · version, when one was released`.

- 2026-12-10 · Weekly newsletter, the pages: `/newsletter` lists the published issues and `/newsletter/<week>` shows one, in both languages · #278
- 2026-12-10 · Weekly newsletter, the published issues in the site data: the data build writes them to `catalog/newsletter.json` as blocks · #277
- 2026-12-10 · Weekly newsletter, the Friday robot: the Action "Weekly newsletter" runs the draft script every Friday and saves `data/newsletter/<week>.md` on `v3` with `published: false` · #276
- 2026-12-10 · Weekly newsletter, the draft script: `node scripts/newsletter.mjs` writes `data/newsletter/<week>.md` with the seals and findings that changed, the items and packs in and out and the 8 biggest star gains since the last commit of at least 7 days ago · #275
- 2026-12-10 · Numbers dashboard, first slice: every Monday the Action "Numbers dashboard" adds the week's public numbers (npm and Release downloads, stars, forks, open issues, packs submitted and approved, catalog size) to `data/numbers.json` · #274
- 2026-12-10 · Module boundaries test: an import that crosses a module limit fails `npm test` and `npm run check` with the rule, the file and the fix; the 24 known exceptions only shrink and `new Error(` in `src` stays at 43 or goes down · #273
- 2026-12-10 · Nothing fails in silence: "Robot watch" opens an issue when a robot fails and closes it on the next success, `npm test` runs every `tests/test-*.mjs` by pattern, "Catalog security" tests before it saves · #271
- 2026-12-10 · Pack cover, first slice: a cover on every pack card, on the pack page and in the link preview; a cover for each of the 30 packs and one per theme · #270 · 3.11.0
- 2026-12-10 · Pull request policy in "Validate": one slice at a time, a `fix` comes with a test, only people sign commits; `ship` requires the check · #269
- 2026-12-10 · Flows and delivery commands: `docs/FLOWS.md`, `npm run check`, `npm run ship`, the pre-push hook that guards `v3`, the rollback steps · #268
