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

- 2026-12-12 · Install with your AI, slice 2: `.claude-plugin/marketplace.json` is generated from the catalog, each plugin pinned to its analyzed commit and validated in CI; with Claude Code chosen, an offerable item with `plugin` shows `claude plugin marketplace add Howlks/specialist-gerenciador` and its `install` (`specs/site/install-with-ai.md` R7 to R11) · #346
- 2026-12-12 · English names, slice 3, mechanical: the catalog envelope and the pack theme (`items`, `packs`, `themes`, `kinds`, `environments`, `prerequisites`, `version`, `updatedAt`…), with the newsletter comparing from the first commit with `items` (`specs/planned/english-names.md` R18, `specs/operations/weekly-newsletter.md` R6) · #345 · 3.55.2
- 2026-12-12 · Manager usability review 2: Fila, Uso, Meu PC, Ajustes, Na web and the menu, with the current screen kept in view in a narrow window, "Copiado" only when the copy worked, named buttons for screen readers, the memory field with its unit and feedback, and settings that say when saving failed (`specs/manager/job-queue.md` R31, `specs/manager/usage.md` R28 and R29, `specs/manager/my-pc.md` R12 and R17, `specs/manager/settings.md` R21 and R22, `specs/manager/on-the-web.md` R23) · #344 · 3.55.1
- 2026-12-12 · Install with your AI, slice 1: the site asks which AI the user has once (`ia` in the local state) and shows the path that AI takes: the one-click manager links, the whole Claude Code commands with the seal and a copy button, "Já vem no Claude", or "Sem caminho nesta IA" (`specs/site/install-with-ai.md`) · #343 · 3.55.0
- 2026-12-12 · The site names its category, "package manager for AI coding agents", in titles, per-page descriptions, structured data, `llms.txt` and the new `llms-full.txt`, the README and the npm description (`specs/site/seo.md` R1 to R5, R19 to R21) · #342 · 3.54.0
- 2026-12-12 · Maintenance off: the site is open again (`specs/site/maintenance-mode.md`) · #341
- 2026-12-12 · English names, slice 2: the `data/*.json` files get English names (`catalog`, `community`, `courses`, `stats`, `ignored`, `maintenance`, `security`, `security-review`), with every reader, workflow and the newsletter's history lookup (`specs/planned/english-names.md` R17) · #340 · 3.53.2
- 2026-12-12 · English names, slice 1 of 15, no compatibility: item fields `poderes`, `usos`, `alvos`, `acesso`, `disco` become `powers`, `uses`, `targets`, `access`, `disk` in the catalog and every reader (`specs/planned/english-names.md` R14 to R30) · #339 · 3.53.1
- 2026-12-12 · Maintenance keeps the site in search: no `noindex`, no redirect, the notice covers the page in a frame and the sitemap keeps every page (`specs/site/maintenance-mode.md` R15) · #338
- 2026-12-12 · Create a skill, slice 5 (done): the site page `/create-skill` builds the SKILL.md in the browser with the same core template and downloads it, nothing sent; `skill publish` validates and prints the prefilled catalog proposal (`specs/site/create-skill-page.md`, `specs/core/create-skill.md` R17) · #337 · 3.53.0
