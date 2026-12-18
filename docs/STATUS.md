# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Weekly newsletter, the first edition: the week 51 draft published on 2026-12-18 (`specs/operations/weekly-newsletter.md`).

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

- 2026-12-18 · English names, slice 12b: the user `SA_*` variables (`SA_NO_OPEN`, `SA_NO_START`, `SA_NO_INSTALL`, `SA_CONNECTOR_LIMIT`, `SA_CONNECTOR_PORT`, `SA_PACKAGE`, `SA_PROOF`, `SA_ISOLATION`) in the code and both installers; an old name is ignored (`specs/planned/english-names.md` R27) · #371
- 2026-12-18 · English names, slice 12a: the CLI's Portuguese commands and flags are gone with no alias (`instalar`, `--sim`, `--compacto`…); a typed one gets the normal unknown command or flag error (`specs/planned/english-names.md` R27) · #370 · 3.59.7
- 2026-12-18 · English names, slice 11: the home folder file and folder names (`agent/`, `agent.json`, `current.json`, `windows.json`, `account/`, `trash/`, `library/manifest.json`…), the shared profile keys and ids, on specialist-context 3.0.0 with `contextCatalog` and `fromLibrarySeal` gone; an older install needs a reinstall (`specs/planned/english-names.md` R26) · #369 · 3.59.6
- 2026-12-18 · English names, slice 10b: the keys left in the other data files (`courses.json` and its status values, `security.json`, `stats.json`, `maintenance.json`, `community.json`, `catalog/npm.json`) and the scripts' parameter names, with the newsletter baseline (`specs/planned/english-names.md` R25a) · #367 · 3.59.5
- 2026-12-18 · The release-diff test turns off git's automatic maintenance, whose lock file could appear in a folder snapshot and failed the 3.59.4 release once · #366
- 2026-12-18 · English names, slice 10: the keys inside the home folder files (`agente.json`, `atual.json`, `janelas.json`, `status.json` and its values, the usage history, the vault user and the synced Drive profile); an older file reads as empty, never crashes the start (`specs/planned/english-names.md` R25) · #364 · 3.59.4
- 2026-12-18 · English names, slice 9: the `catalog/app.json` and `data/config.json` keys (`version`, `generatedAt`, `app.agent`, `brand`, `owner`, `curation`, `funding`, `affiliates`, `community`, `courses`, `account`…), with the installers, the agent feed and the newsletter baseline; a 3.x agent no longer sees updates and needs a reinstall (`specs/planned/english-names.md` R24) · #363 · 3.59.3
- 2026-12-18 · README opens with the problem it solves and five lines on what the tool does (find, install, manage, check the PC, keep the context lean), in English and in the Portuguese summary · #362
- 2026-12-13 · English names, slice 8, mechanical: the catalog values (categories, themes, levels, uses, access, seal and reading levels, status filter) with their i18n keys, CSS classes and theme covers; an old Explore link opens without that filter (`specs/planned/english-names.md` R23) · #356 · 3.59.2
- 2026-12-13 · Flaky tests made deterministic under load: waits instead of instant focus checks, real-command tests run four at a time, explicit timeouts for the heavy tests and retried temp-folder cleanup on Windows; no test skipped and no assertion removed · #355
