# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Security, phase 2, what is left: `bloqueado` in curation, in the plan and on the install button (R13) (`specs/planned/security-phase-2.md`).
2. Pack cover in the manager's Packs screen (`specs/site/pack-cover.md` R8).
3. The cover drawing script and its part list in the repository, so a new pack gets its cover in the same pull request (`specs/site/pack-cover.md`, known failures).
4. Module boundaries, the listed exceptions: a public path for the test helpers of the core, so the 15 imports by path from the tests of the manager and of the terminal leave the list (R3, R7).
5. Numbers dashboard, the site serves the file at `/numbers.json` (`specs/operations/numbers-dashboard.md` R9).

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

- 2026-12-11 · Security, phase 2, the per-item report: `/pt/security/<id>` and `/security/<id>` show the analyzed commit, the files read and their hash, and the findings by layer; the drawer links to it · #293 · 3.16.0
- 2026-12-11 · Security, phase 2, the label on the site and in the connector: the site drawer and the pack page show the core label (none for `risco`; on the site `fixado` only by exact versions) and the date line names the commit; the connector cards carry `securityLabel` · #291 · 3.15.0
- 2026-12-11 · Method gates, the weekly health report: `npm run health` and the Monday robot keep one issue, "Repository health · Saúde do repositório", with the robots failing, the branches older than 14 days with no open pull request, the pull requests open for more than 7 days and the partial specs (`specs/operations/health-report.md`) · #289
- 2026-12-11 · Security, phase 2, the catalog hash: the site feed `app.json` carries the sha256 of `/catalog.json`, and the terminal (`--update`) and the agent keep a downloaded catalog only when it matches · #288 · 3.14.0
- 2026-12-11 · Module context, the spec index: `scripts/spec-index.mjs` writes the index of `docs/specs/README.md` from the specs, `npm test` and `npm run check` fail while it is out of date, and the index has a limit of 20,000 characters · #287
- 2026-12-11 · Module context, the code map: `docs/ARCHITECTURE.md` keeps the map (the tree, how the parts connect, the modules, the commands, the publishing) under 6,000 characters, and the diagrams move to `docs/DIAGRAMS.md` · #286
- 2026-12-11 · Module context, first slice: an `AGENTS.md` in each of the six modules, and `npm test` keeps what an agent reads under its limits (the root and module `AGENTS.md`, the registry, the flows, the decisions, the specs; the eleven long specs may only shrink) · #285
- 2026-12-11 · Weekly newsletter, the curator is told: when the Action saves a draft, a second job that can only open issues opens "Newsletter draft · Rascunho da newsletter" with the link to the file and the steps to publish · #284
- 2026-12-11 · `ship` runs again a run whose job GitHub never started: after the merge, a run that failed only because no runner took a job is run again up to its attempt 4, and nothing runs again next to a real failure or a refused approval · #283
- 2026-12-10 · Weekly newsletter, one draft starts where the other ended: a draft names the commit of its data and the next one compares from it, so no change is left out or told twice · #281
