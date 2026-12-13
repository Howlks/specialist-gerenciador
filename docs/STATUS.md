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

- 2026-12-13 · Creator courses on the community page: each approved course with its creator and a direct "Ver o curso" link to the creator's sales page (affiliate links marked), and an invitation to ask while the list is empty (`specs/site/creator-courses.md` R8) · #353
- 2026-12-13 · English names, slice 6: the repository stats (`gh.stars`, `contributors`, `funding`, `license`, `created`, `archived`, `language`, `size`) and the stats file keys, with the newsletter comparing from the first commit with them (`specs/planned/english-names.md` R21) · #352 · 3.58.1
- 2026-12-12 · Install with your AI, slice 4 (done): skill `.zip` files built at publish time from the analyzed commit, only MIT-like licenses and fully read files, offered in the Claude chat row with the upload steps (`specs/site/install-with-ai.md` R14 to R16) · #351 · 3.58.0
- 2026-12-12 · English names, slice 5: advanced use on items and packs (`advanced`, `risk`, `network`, `en.risk`, `en.network`), also written by the risk gate (`specs/planned/english-names.md` R20) · #350 · 3.57.1
- 2026-12-12 · Install with your AI, slice 3: the `mcp` item field and the "Abrir no Cursor" / "Abrir no VS Code" links, with the command or address shown whole (`specs/site/install-with-ai.md` R12, R13) · #349 · 3.57.0
- 2026-12-12 · English names, slice 4: the media keys (`videos[]` `title`, `creator`, `channel`, `language`, `checked`; `preview` and its fields) (`specs/planned/english-names.md` R19) · #347 · 3.56.1
- 2026-12-12 · Install with your AI, slice 2: `.claude-plugin/marketplace.json` is generated from the catalog, pinned to the analyzed commits and validated in CI; the site shows the `marketplace add` and `install` commands (`specs/site/install-with-ai.md` R7 to R11) · #346 · 3.56.0
- 2026-12-12 · English names, slice 3, mechanical: the catalog envelope and the pack theme (`items`, `packs`, `themes`, `kinds`, `environments`, `prerequisites`, `version`, `updatedAt`…), with the newsletter comparing from the first commit with `items` (`specs/planned/english-names.md` R18, `specs/operations/weekly-newsletter.md` R6) · #345 · 3.55.2
- 2026-12-12 · Manager usability review 2: Fila, Uso, Meu PC, Ajustes, Na web and the menu, with the current screen kept in view in a narrow window, "Copiado" only when the copy worked, named buttons for screen readers, the memory field with its unit and feedback, and settings that say when saving failed (`specs/manager/job-queue.md` R31, `specs/manager/usage.md` R28 and R29, `specs/manager/my-pc.md` R12 and R17, `specs/manager/settings.md` R21 and R22, `specs/manager/on-the-web.md` R23) · #344 · 3.55.1
- 2026-12-12 · Install with your AI, slice 1: the site asks which AI the user has once (`ia` in the local state) and shows the path that AI takes: the one-click manager links, the whole Claude Code commands with the seal and a copy button, "Já vem no Claude", or "Sem caminho nesta IA" (`specs/site/install-with-ai.md`) · #343 · 3.55.0
