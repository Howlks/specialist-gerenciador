# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Data-loss fix: two items with one name stay two when switched off and in a backup (`specs/core/git-backup.md`).
2. Catalog: installs with a fixed version, and an older app skips only the types it does not know (`specs/core/catalog-format.md`).
3. Round 4 of the manager and the team policy: every action judges what it writes (`specs/core/team-policy.md`).

## Parked

Not in the queue until the line says what unblocks it.

- Advisor, library side (`specialist-context`): started locally, not pushed. Same.
- The cover drawing script in the repository (`specs/site/pack-cover.md`); the 15 test imports by path (R3, R7). Unblock when the queue has room.
- Discord notifications (`specs/operations/discord-notifications.md`): built, off until the webhook secret exists.
- Drive share on the site (`specs/site/drive-share.md`): waits for the Picker key.
- English names, the remaining phases (`specs/planned/english-names.md`): wait for owner decisions.

## Delivered

Newest first, ten at most; older ones are in Releases. `date · slice · pull request · version, when one was released`.

- 2026-12-25 · Site for the launch: the first newsletter, pages that open faster under a weight budget, an Install button on each item, and a quarterly report frozen by a robot (`specs/site/site-speed.md`, `specs/site/newsletter.md`) · #412
- 2026-12-25 · Safety of the catalog: the scan reads what a link leads to and never gives a clean seal to an instruction it could not read (`specs/operations/scan-links.md`); programs that update themselves say so before the install (`specs/core/catalog-format.md`) · #411 · 3.66.1
- 2026-12-25 · Eight AIs: skills and connectors in Antigravity, Gemini CLI, VS Code, Windsurf and OpenCode too; rules in the catalog; a profile change asks a person first; what loads in every conversation (`specs/core/more-ais-and-manifest.md`, `specs/core/profile-requests.md`); an update without its signature is refused (`specs/planned/signing-and-sbom.md`) · #403 · 3.66.0
- 2026-12-25 · Security fix: the plan of `backup pull` and the Drive restore judge a copy exactly as the library imports it, so no connector comes in unseen (`specs/core/git-backup.md` R16) · #402 · 3.65.2
- 2026-12-25 · Security fix: `backup pull` shows everything a connector would run, and nothing in the repository runs on the way in (`specs/core/git-backup.md` R2, R16) · #401 · 3.65.1
- 2026-12-25 · Control in the window and the terminal: windows for team policy, private catalog, rules, overlap, Git backup and analysis; install your own rule file in each AI (`specs/core/rules-and-instructions.md`); a profile that keeps only some tools of a connector (`specs/core/per-tool-profile.md`); a connector with limits on Linux (`specs/core/sandboxed-connector.md`) · #400 · 3.65.0
- 2026-12-25 · Site and teams: every page has its `/pt` twin, readable contrast, the marketplace calculator and site starters (`specs/site/routes-and-static-export.md`); private catalog, team policy, rules, overlap and Git backup in the terminal (`specs/core/team-policy.md`, `specs/core/git-backup.md`) · #398 · 3.64.0
- 2026-12-25 · Security and trust: what was read of each item and what no analysis checks, `analyze` for a folder or repository outside the catalog, and a signed package that the agent checks before it updates (`specs/planned/security-phase-2.md`, `specs/planned/signing-and-sbom.md`) · #397 · 3.63.0
- 2026-12-25 · Manager for every AI: install, turn off and remove by AI, Claude Code agents in Installed, Profiles, Usage and Tips, a warning before a change that costs the cache, and `CLAUDE_CONFIG_DIR` respected for agents (`specs/manager/manager-across-ais.md`) · #395 · 3.62.0
- 2026-12-25 · Terminal in Portuguese and English: every command, question, plan and error, the connector and the agent's log follow the system language, `SA_LANG` or `--lang` (`specs/core/cli-commands.md`) · #394 · 3.61.0
