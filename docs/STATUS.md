# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slice in progress is the open pull request that is not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Its description holds the slice brief and the handoff. There is one at most.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Flows and delivery commands: `docs/FLOWS.md`, `npm run check`, `npm run ship`, the pre-push hook, the `/slice`, `/bug` and `/handoff` shortcuts, the rollback steps in `docs/PUBLISHING.md` (R19 to R21). `check` has to pass on Windows, where part of the full gate fails today.
2. Pull request policy in "Validate": one slice at a time, a `fix` needs a test, no AI as commit author (R15 to R18).
3. Pack cover, first slice (`specs/planned/pack-cover.md`).
4. Nothing fails in silence: `npm test` finds every `tests/test-*.mjs` by pattern, the CSS modules test passes again, "Robot watch" opens an issue when a robot fails, and "Catalog security" runs the tests before it pushes (R14, R23).
5. Numbers dashboard, first slice (`specs/planned/numbers-dashboard.md`).
6. Module boundaries test, with the nine known exceptions and the ceiling of bare errors (R1 to R9).
7. Weekly newsletter, first slice (`specs/planned/weekly-newsletter.md`).
8. Module context: an `AGENTS.md` in each of the six modules, the context budget test, `docs/ARCHITECTURE.md` cut down to the map, the spec index generator in `scripts/` (R10 to R13).
9. Security, phase 2: what stayed out of 3.10.0 (`specs/planned/security-phase-2.md`).
10. Weekly health report (R24).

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

- 2026-12-10 · Delivery registry (this file) and `npm run live` · #267
- 2026-12-09 · "Update catalog" runs again: tests untied from robot-updated catalog data, and a read ends only after its thread exits · #265 · 3.10.1
- 2026-12-09 · Discussion categories renamed on the site · #264
- 2026-12-09 · Security phase 2 in the manager, account projects on the site, full scan follow-up, hooks banner fix · #263, #259, #257, #258 · 3.10.0
