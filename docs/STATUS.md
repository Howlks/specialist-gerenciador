# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Discover, phase 1: no empty blocks, search with synonyms and packs in the results, the packs of each item, one verb to install, /packs without the 18-filter side panel.
2. Discover, phase 2: Explore with tabs Projects, Packs and News (from `added`), `/feed.json`, share buttons, preview images.
3. Community with real content: the first packs from creators and curation, with author and channel.
4. Submit a project by its URL (`specs/planned/submit-by-url.md`).
5. Public creator profile (`specs/planned/profile-showcase.md`).
6. Weekly newsletter, the first edition: the week 51 draft published on 2026-12-18 (`specs/operations/weekly-newsletter.md`).
7. English as the default language of the site (`specs/site/language.md`).
8. Report a pack or an item: a "Report a problem" button that opens a ready issue, with no server.
9. Pack cover in the manager's Packs screen (`specs/site/pack-cover.md` R8).
10. Security, phase 2, what is left: `bloqueado` in curation, in the plan and on the install button (R13) (`specs/planned/security-phase-2.md`).

## Parked

Not in the queue until the line says what unblocks it.

- Guides "how it works and what changes on your computer" (`specs/planned/guides-and-tips.md`): started on a local branch, not pushed. Unblocks when it reaches the top of the build order.
- Advisor, library side (`specialist-context`): started locally, not pushed. Same.
- The cover drawing script in the repository (`specs/site/pack-cover.md`); the 15 test imports by path (R3, R7); `/numbers.json` (`specs/operations/numbers-dashboard.md` R9). Unblock when the queue has room.
- Discord notifications (`specs/planned/discord-notifications.md`): waits for the webhook secret.
- Drive share on the site (`specs/site/drive-share.md`): waits for the Picker key.
- English names, the remaining phases (`specs/planned/english-names.md`): wait for owner decisions.

## Delivered

Newest first, ten at most; older ones are in Releases. `date · slice · pull request · version, when one was released`.

- 2026-12-12 · Discover, phase 0: `added`, the day each item and pack entered the catalog, shown on the site (`specs/operations/catalog-added-date.md`) · #299 · 3.19.0
- 2026-12-12 · The daily security scan saves again: tests no longer assume items without `seg.commit` · #298 · 3.18.1
- 2026-12-12 · Lean home: 7 blocks instead of 13 (`specs/site/home-page.md`) · #296 · 3.18.0
- 2026-12-11 · Header: only the sign-in and the menu at the right · #295 · 3.17.0
- 2026-12-11 · Method gates: three slices in parallel at most (`scripts/pr-policy.mjs`, R15) · #294
- 2026-12-11 · Security, phase 2, the per-item report: `/pt/security/<id>` and `/security/<id>` show the analyzed commit, the files read and their hash, and the findings by layer; the drawer links to it · #293 · 3.16.0
- 2026-12-11 · Security, phase 2, the label on the site and in the connector: the site drawer and the pack page show the core label (none for `risco`; on the site `fixado` only by exact versions) and the date line names the commit; the connector cards carry `securityLabel` · #291 · 3.15.0
- 2026-12-11 · Method gates, the weekly health report: `npm run health` and the Monday robot keep one issue, "Repository health · Saúde do repositório", with the robots failing, the branches older than 14 days with no open pull request, the pull requests open for more than 7 days and the partial specs (`specs/operations/health-report.md`) · #289
- 2026-12-11 · Security, phase 2, the catalog hash: the site feed `app.json` carries the sha256 of `/catalog.json`, and the terminal (`--update`) and the agent keep a downloaded catalog only when it matches · #288 · 3.14.0
- 2026-12-11 · Module context, the spec index: `scripts/spec-index.mjs` writes the index of `docs/specs/README.md` from the specs, `npm test` and `npm run check` fail while it is out of date, and the index has a limit of 20,000 characters · #287
