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

- 2026-12-12 · English names, slice 2: the `data/*.json` files get English names (`catalog`, `community`, `courses`, `stats`, `ignored`, `maintenance`, `security`, `security-review`), with every reader, workflow and the newsletter's history lookup (`specs/planned/english-names.md` R17) · #340
- 2026-12-12 · English names, slice 1 of 15, no compatibility: item fields `poderes`, `usos`, `alvos`, `acesso`, `disco` become `powers`, `uses`, `targets`, `access`, `disk` in the catalog and every reader (`specs/planned/english-names.md` R14 to R30) · #339 · 3.53.1
- 2026-12-12 · Create a skill, slice 5 (done): the site page `/create-skill` builds the SKILL.md in the browser with the same core template and downloads it, nothing sent; `skill publish` validates and prints the prefilled catalog proposal (`specs/site/create-skill-page.md`, `specs/core/create-skill.md` R17) · #337 · 3.53.0
- 2026-12-12 · Create a skill, slice 4: "Num projeto" in the manager screen, through the agent's own folder dialog, and `skill validate` reads the whole skill folder with no network (`specs/core/create-skill.md` R16, `specs/manager/create-skill-screen.md` R6) · #336 · 3.52.0
- 2026-12-12 · Create a skill, slice 3: the "Criar" screen in the manager asks the same questions, shows the preview, the format check and the security read, and saves to the chosen AIs, all or none, never replacing (`specs/manager/create-skill-screen.md`) · #335 · 3.51.0
- 2026-12-12 · Create a skill, slice 2: `skill create --ai claude|cursor|codex|all [--project]` writes into each AI's skills folder, all or nothing, never overwriting; `--from <answers.json>`; `skill validate <path>` (`specs/core/create-skill.md` R12 to R15) · #334 · 3.50.0
- 2026-12-12 · Create a skill, slice 1: `specialist-agent skill create` asks a few questions in the terminal and saves a SKILL.md only when the format and the security read pass, never overwriting (`specs/core/create-skill.md`) · #333 · 3.49.0
- 2026-12-12 · Customer service and quote packs for small businesses: the in-house skills `customer-replies` (drafts replies from the business facts, always offers a person, never sends) and `quote-builder` (itemized quote computed in cents by a script, with validity and "não é nota fiscal") (`specs/operations/service-and-quote-packs.md`) · #332 · 3.48.0
- 2026-12-12 · Marketplace listing pack: the in-house skill `marketplace-listing` writes a Shopee and Mercado Livre listing from the user's facts only, within each one's official rules (`specs/operations/marketplace-listing-pack.md`) · #331 · 3.47.0
- 2026-12-12 · `geo ask`: the GEO skill can ask OpenAI, Gemini and Perplexity with the user's own keys, typed only in a hidden prompt of their terminal, never saved or shown (`specs/core/cli-geo-ask.md`) · #330 · 3.46.0
