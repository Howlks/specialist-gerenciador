# Specs

One spec per feature. It says what the feature does, the rules that apply, where the code is, which test covers it and what is broken. It is the source of truth for behavior: the other files in `docs/` are how-to guides (publishing, curating, setting up the account).

## How to use

- **Before touching a feature:** read only its spec. Do not read the whole folder.
- **Behavior changed:** change the spec in the same commit. A new rule gets a new number; a rule that was dropped is deleted.
- **New feature:** write the spec in `planned/` before the code. When the code lands, move it to the area folder and change the status.
- **Found a bug and will not fix it now:** note it in "Known failures", with `path:line`.
- **Fixed it:** remove it from the list and cite the test.
- **Added, moved or renamed a spec, or changed its status or the first sentence of a planned one:** run `node scripts/spec-index.mjs --fix`. `npm test` fails while the index below is not what it writes.

## Template

```
# <Feature name>

> Status: ready | partial | planned · Area: site | manager | core | operations

## What it does       (2 to 4 lines)
## Rules              (R1, R2…; each one can be checked in a test)
## Files              (path:line — role)
## Tests              (path — what it covers, or "No test.")
## Known failures     (confirmed bug with path:line; "suspected" when it is one)
```

Up to about 60 lines. Past that, the feature is two features.

`npm test` checks every `path:line` reference in `docs/` (the file exists, the lines are in it, and every name after ` — `, or its container, is on those lines); `node scripts/check-spec-refs.mjs --fix` moves the numbers whose symbol has a single declaration (except a name written as a call, `x()`, that the file also calls elsewhere, since the reference may cite the call), and the rest it lists are fixed by hand.

## Areas

- `site/`: the static site (`apps/web`).
- `manager/`: the local agent and the window (`apps/manager`).
- `core/`: the shared rules, the terminal, sync and the plugin (`packages/core`, `packages/cli`, `packages/sync`, `plugins/`).
- `operations/`: the catalog, security and publishing (`scripts/`, `.github/`, `data/`).
- `planned/`: what has no code yet.

## Build order

The `planned/` specs, by stage. Each stage delivers a bit of each front (program, security, learning and community), and the next one only starts once the previous one is live. Within a stage, the list order applies. Several specs repeat the same open decision: answer it once and fix all of them before building.

0. **Open without danger:** no planned spec. The data loss and confirmation fixes are already in the code and in each feature's spec; the remaining defects are in the issues with the `bug` label, and each fix changes the feature's spec. The publishing roadmap is in [PUBLISHING.md](../PUBLISHING.md) and [COMMUNITY.md](../COMMUNITY.md).
1. **Create and share:** [pack page](site/pack-page.md) (done), [item page](site/item-page.md) (done), [pack cover](site/pack-cover.md) (first slice done), [numbers dashboard](operations/numbers-dashboard.md) (first slice done), [weekly newsletter](operations/weekly-newsletter.md) (first slice done) and [Discord notifications](planned/discord-notifications.md).
2. **Trust:** [security, phase 2](planned/security-phase-2.md), [security scan of every item](planned/full-catalog-scan.md), [security report](core/security-report.md) (done), [ecosystem report](planned/ecosystem-report.md), [agents in the catalog](planned/agents-in-catalog.md), [hosted connector](planned/hosted-connector.md), [install ranking](planned/install-ranking.md) and [reference setups](core/reference-setups.md) (done).
3. **Profiles and community:** [advisor](planned/advisor.md), [per-tool profile](planned/per-tool-profile.md), [guides and tips](planned/guides-and-tips.md), [the AI explains the item](planned/ai-explains-item.md), [profiles screen](planned/profiles-screen.md), [profile showcase](planned/profile-showcase.md), [community tips](operations/community-tips.md) (first slice done), [system tips](planned/system-tips.md), [create a skill](core/create-skill.md) (first slice done), [analyze an item from outside](planned/analyze-outside-item.md), [Git backup](planned/git-backup.md) and [cache cost warning](planned/cache-cost-warning.md).
4. **Each AI and teams:** [manager across all AIs](manager/manager-across-ais.md) (done), [manage Cursor and Codex](planned/manage-cursor-and-codex.md), [more AIs and manifest](core/more-ais-and-manifest.md), [install from the web](planned/install-from-web.md), [private catalog](planned/private-catalog.md), [team policy](planned/team-policy.md), [rules and instructions](planned/rules-and-instructions.md), [cross-project overlap](planned/cross-project-overlap.md) and [eval score](planned/eval-score.md).
5. **Later:** [signing and SBOM](planned/signing-and-sbom.md), [sandboxed connector](planned/sandboxed-connector.md) and [submit by URL](operations/submit-by-url.md) (done).

Alongside the stages: [English names](planned/english-names.md), one slice per PR, in its own order, with no compatibility (P1 to P3 and slice 1 are done).

## Index

<!-- index:start (generated by scripts/spec-index.mjs; run it with --fix, do not edit by hand) -->

### site (44)

- [Account page](site/account-page.md)
- [Back to top](site/back-to-top.md)
- [Browser local state](site/local-state.md)
- [Community](site/community.md)
- [Community hub](site/community-hub.md)
- [Compare items side by side](site/compare-items.md)
- [Create a skill: the site page](site/create-skill-page.md)
- [Creator courses](site/creator-courses.md)
- [Creator page](site/creator-page.md)
- [Example pages](site/example-pages.md)
- [Explore and filters](site/explore-and-filters.md)
- [Find your pack](site/find-your-pack.md)
- [GitHub stars](site/github-stars.md)
- [Google account on the site](site/site-google-account.md)
- [Home page](site/home-page.md)
- [Install with your AI](site/install-with-ai.md)
- [Installers (`install.ps1` and `install.sh`)](site/installers.md)
- [Item drawer](site/item-drawer.md)
- [Item page](site/item-page.md)
- [Language](site/language.md)
- [Legal pages and terms](site/legal-pages.md)
- [Maintenance mode](site/maintenance-mode.md)
- [My PC and verdict](site/my-pc-and-verdict.md)
- [My setup](site/my-setup.md)
- [News page](site/news.md)
- [Newsletter pages](site/newsletter.md)
- [One click (`specialist-agent://` links)](site/one-click.md)
- [Pack cover](site/pack-cover.md)
- [Pack page](site/pack-page.md)
- [Packs](site/packs.md)
- [Preview and creator videos](site/preview-and-videos.md)
- [Report a problem](site/report-problem.md)
- [Routes and static export](site/routes-and-static-export.md)
- [Scripts and .zip in the browser](site/scripts-and-zip.md)
- [Security seal and README seal](site/security-and-seals.md)
- [Send and open a pack through Google Drive](site/drive-share.md)
- [SEO (title, canonical, sitemap)](site/seo.md)
- [Setup code and sharing](site/setup-code-and-sharing.md)
- [Share an item or a pack](site/share.md)
- [Shared pack](site/shared-pack.md)
- [Site header](site/site-header.md)
- [Support (Pix and GitHub Sponsors)](site/support.md)
- [Supporters list](site/supporters.md)
- [Trending this week](site/trending-week.md)

### manager (31)

- [Agent self-update](manager/agent-self-update.md)
- [App window, PWA and no-agent screen](manager/app-window-pwa-no-agent.md)
- [Catalog and feed inside the agent](manager/catalog-and-feed.md)
- [Check for updates and status](manager/update-check.md)
- [Claude Code version and the Update Claude button](manager/claude-code-version.md)
- [Community in the window](manager/community.md)
- [Confirmation in the window](manager/window-confirmation.md)
- [Create a skill: the manager screen](manager/create-skill-screen.md)
- [Details drawer, security and media](manager/drawer-and-media.md)
- [Discover screen](manager/discover-screen.md)
- [Drive backup and export](manager/drive-backup-and-export.md) — partial
- [External requests](manager/external-requests.md)
- [Files on disk](manager/files-on-disk.md)
- [Google account](manager/google-account.md)
- [Hooks and permissions](manager/hooks-and-permissions.md)
- [Install plan and advanced use](manager/install-plan-and-advanced-use.md)
- [Install, update, enable, disable and remove](manager/install-update-toggle-remove.md)
- [Installed screen](manager/installed-screen.md)
- [Job queue](manager/job-queue.md)
- [Local server and network defenses](manager/local-server.md)
- [Log](manager/log.md)
- [Manager across all AIs](manager/manager-across-ais.md)
- [My PC](manager/my-pc.md)
- [On the web (skills for Claude.ai)](manager/on-the-web.md)
- [Packs screen](manager/packs-screen.md)
- [Roll back, skip version and what's new](manager/rollback-skip-whats-new.md)
- [Scan what is installed](manager/scan-installed.md)
- [Session, secret code and window key](manager/session-and-window-key.md)
- [Settings](manager/settings.md)
- [Usage](manager/usage.md)
- [Window demo and preview](manager/demo-and-preview.md)

### core (33)

- [Catalog filters and search](core/filters-and-search.md)
- [Catalog format](core/catalog-format.md)
- [Catalog: validate, normalize, load and download](core/catalog-validate-download.md)
- [Claude Code plugin and marketplace](core/plugin-and-marketplace.md) — partial
- [CLI: commands and flags](core/cli-commands.md)
- [CLI: geo ask, other AIs with the user's own key](core/cli-geo-ask.md)
- [CLI: install](core/cli-install.md)
- [CLI: open and agent](core/cli-open-and-agent.md)
- [CLI: pro](core/cli-pro.md)
- [CLI: roll back](core/cli-rollback.md)
- [Connector tools](core/connector-tools.md)
- [Controller: adapters (Claude Code, Cursor, Codex)](core/controller-adapters.md) — partial
- [Controller: cost measurement](core/controller-cost-measurement.md) — partial
- [Controller: library](core/controller-library.md) — partial
- [Controller: profiles](core/controller-profiles.md)
- [Controller: router and suggestion by task](core/controller-router-and-suggestion.md) — partial
- [Create a skill](core/create-skill.md)
- [GitHub counts](core/github-counts.md)
- [Google sign-in](core/google-login.md)
- [Hardware and verdict](core/hardware-and-verdict.md)
- [Install plan](core/install-plan.md)
- [MCP connector](core/mcp-connector.md)
- [Media: preview and creator videos](core/media.md)
- [More AIs and project manifest](core/more-ais-and-manifest.md) — partial
- [Packaging of the npm package](core/packaging.md)
- [Prerequisites](core/prerequisites.md)
- [Reference setups](core/reference-setups.md)
- [Security report](core/security-report.md)
- [Setup codes](core/setup-codes.md)
- [Shared profiles](core/shared-profiles.md)
- [specialist-agent:// links](core/specialist-agent-links.md)
- [Synced profile and Drive](core/synced-profile-and-drive.md)
- [Targets and dependencies](core/targets-and-dependencies.md)

### operations (28)

- [Author claim](operations/author-claim.md)
- [Catalog changes feed](operations/catalog-changes-feed.md)
- [Catalog entry date](operations/catalog-added-date.md)
- [Catalog security](operations/catalog-security.md)
- [Catalog validation](operations/catalog-validation.md)
- [Community showcase](operations/community-showcase.md) — partial
- [Community submission by repository URL](operations/submit-by-url.md)
- [Community tips](operations/community-tips.md)
- [Curation and discovery](operations/curation-and-discovery.md)
- [Customer service and quote packs](operations/service-and-quote-packs.md)
- [Data pipeline](operations/data-pipeline.md)
- [Delivery commands](operations/delivery-commands.md)
- [Gates, variables and secrets](operations/gates-and-secrets.md) — partial
- [GitHub surfaces](operations/github-surfaces.md)
- [Health report](operations/health-report.md)
- [In-house skills, the GEO pack and the video cuts pack](operations/house-skills.md)
- [Install test](operations/install-test.md)
- [Marketplace listing pack](operations/marketplace-listing-pack.md)
- [Method gates](operations/method-gates.md) — partial
- [Numbers dashboard](operations/numbers-dashboard.md) — partial
- [Site publishing and maintenance mode](operations/site-publishing-and-maintenance.md)
- [Spec index](operations/spec-index.md)
- [Stats update](operations/stats-update.md)
- [Supply chain of the project itself](operations/supply-chain.md) — partial
- [UGC ad pack, made with AI](operations/ugc-ad-pack.md)
- [Versioning and release](operations/versioning-and-release.md)
- [Video suggestions](operations/video-suggestions.md)
- [Weekly newsletter](operations/weekly-newsletter.md) — partial

### planned (27)

- [Advisor](planned/advisor.md): It is the Specialist inside the user's AI.
- [Agents in the catalog](planned/agents-in-catalog.md): The catalog gets agents as an item type: an agent file that the AI calls for a task, such as reviewing, testing or designing.
- [Analyze an item from outside the catalog](planned/analyze-outside-item.md) — partial: The user points at a folder, pastes the address of a GitHub repository or picks a skill, plugin or connector they already have installed and that is not in the catalog.
- [Cache cost warning](planned/cache-cost-warning.md): Switching profiles or enabling and disabling an item changes the start of the prompt of an open Claude Code session.
- [Configuration backup in a Git repository](planned/git-backup.md): The context controller's library and profiles exist today only on this computer and in the Drive backup (`manager/drive-backup-and-export.md`).
- [Cross-project overlap](planned/cross-project-overlap.md): `specialist-agent overlap` reads each AI's global folder and the computer's projects and shows three things: the same skill, agent, command or connector copied into several places, different versions of the same item, and items with different names that do the same thing.
- [Discord notifications](planned/discord-notifications.md): When a community pack is approved, a version is released or a newsletter is published, a message goes to a Discord channel through a webhook.
- [Ecosystem report](planned/ecosystem-report.md): Every quarter, a public report sums up what the catalog's security read found: how many items were read, how many have a finding and of which kind.
- [English names](planned/english-names.md) — partial: Every code name becomes English: routes and sub-routes, API and protocol paths, MCP tool names, JSON and storage keys, file names, identifiers, CLI names, CI names.
- [Guides and tips: how it works, is it safe, how the big ones do it](planned/guides-and-tips.md): Before installing or enabling, the user reads in plain words what the item is, how it works, what changes on their computer and what the security check read and did not read.
- [Hosted connector](planned/hosted-connector.md): An MCP connector over HTTP lets the AI search the catalog and read skills without installing anything.
- [Install from the web](planned/install-from-web.md): It lets the user put skills, plugins and connectors into their AI from the site, without the manager.
- [Manage Cursor and Codex](planned/manage-cursor-and-codex.md) — partial: It completes what `manager/manager-across-ais.md` left: after reading the skills and connectors of Cursor and Codex, the user enables, disables, removes and installs in them, from the window and from the terminal, and sees the weight of each one in tokens.
- [Private catalog next to the public one](planned/private-catalog.md): The user or the team points Specialist Agent at their own Git repository, with items and packs in the same format as the catalog.
- [Profile showcase](planned/profile-showcase.md) — partial: For those who do not know what to install: a `/profiles` page with profiles per task (web, video, games, data and writing), some curated in the repository and others submitted by the community.
- [Profile that enables only some of a connector's tools](planned/per-tool-profile.md): Today a profile enables the whole MCP connector or stashes the whole of it.
- [Profiles and context screen](planned/profiles-screen.md): A new screen in the window, "Perfis", shows how much each AI (Claude Code, Cursor and Codex) loads in every conversation, lets the user build and edit profiles (which items stay enabled, which stay stashed) and apply a profile or go back to the previous state, always after the user confirms in the window.
- [Quality score by evaluation](planned/eval-score.md): Each catalog skill gets a measured score: the same task runs without and with the skill, and the score shows the success rate and the tokens spent in both.
- [Ranking by real installs](planned/install-ranking.md): Whoever wants to turns on, in the manager, an anonymous count: for each catalog item installed, the agent sends the item id and nothing else.
- [Rules and instruction files](planned/rules-and-instructions.md): The user sees, measures and controls what the AIs read as instructions: `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, the `.claude/rules` and `.cursor/rules` rules.
- [Sandboxed MCP connector](planned/sandboxed-connector.md): The user installs an MCP connector from the catalog with limits they choose: no network or only the addresses on the list, only the folders they name and without the session's environment variables.
- [Security scan of every item](planned/full-catalog-scan.md): The daily code read starts covering every catalog item, not only `plugin`, `mod`, `skill` and `mcp`.
- [Security, phase 2](planned/security-phase-2.md): Closes the gap between what was analyzed and what is installed: the plan and the update use the released commit and exact versions.
- [Signing, SBOM and provenance](planned/signing-and-sbom.md): The project package leaves the Release signed by the release run itself and with the SBOM inside it.
- [System tips](planned/system-tips.md): The window looks at what is installed and says, with the reason, where the AI can be made lighter or less confused: an enabled item with no use, two items that do the same thing, a global plugin that only one project uses, a high-cost item and an item that does not run on this PC.
- [Team policy: allowlist, required item and audit](planned/team-policy.md): A policy file, in the project repository or on the machine, says which catalog items and which owners are allowed, forbidden or required.
- [The AI explains the item in the conversation](planned/ai-explains-item.md): The MCP connector returns, in `get_item` and `install_plan`, the item's guide: how it works, what changes on the computer and what the check read and did not read.

<!-- index:end -->
