# Team policy: allowed, forbidden and required items, with an audit

> Status: ready · Area: core

## What it does

A policy file, in the project's repository or on the machine, says which catalog items and owners are allowed, forbidden or required. The terminal and the MCP connector refuse what it forbids and say why. `project --check` applies it in CI, and `policy` compares it with the computer; both give an audit in JSON. It guides a team, it is not a wall: whoever edits the file changes the policy, and R21 says what gets past it. The manager follows the machine's file. User guide: `docs/TEAMS.md`.

## Rules

**The file**
R1. Two files apply together. The project's is `specialist-policy.json`, in the working folder or the nearest folder above, up to the one with `.git`; the home folder and above are never looked at. The machine's is `~/.specialist-agent/policy.json`. They are read on every use. No file means no policy.
R2. Format: `{ "version": 1, "allowed": { "items": [], "owners": [] }, "forbidden": { "items": [], "owners": [] }, "required": [] }`. Only `version` is required. Without `allowed`, nothing is restricted; with it empty, nothing is allowed. `items` and `required` are catalog ids; `owners` are GitHub owners, in any case.
R3. A file is invalid, with every problem listed at once, when it is not a JSON object, `version` is not 1, a key is unknown at any level (there is no field to skip a warning), a list is not of texts or passes 2,000, a value is invalid or repeated, or an id is both required and forbidden.
R4. A file that exists and is invalid, unreadable or over 256 KB is never ignored: `requirePolicy` throws `PolicyError` and nothing installs. `policy` and `project --check` show its problems and exit with 1.
R5. The policy only tightens: an allowed or required item keeps every warning, the confirmation and the curation's block.

**Evaluation**
R6. Each file decides on its own, the project's first, and one refusal is enough: `forbidden-item`, `forbidden-owner` or `not-allowed`. Forbidden beats allowed.
R7. An item answers for every owner it comes from: the one of `repo`, of its clone address, of the plugin marketplaces and skills (`skills add`) its commands add, and of the repositories its commands run or clone (`itemOwners`). One forbidden owner refuses it; the allowed list needs all of them, or the item's id. A private catalog item is allowed only by its id, since its owner is the private file's own word.
R8. `buildPlan` takes `policy`. With any refused item, dependencies and packs included, the plan has `refused` (`id`, `reason`, `owner`, `scope`, `file`, `via`) and empty `items`: the whole request installs nothing, whoever runs the plan. It comes before any step, so a refused item at its analyzed commit (`install-plan.md` R25) is neither cloned nor fetched.

**Where it applies**
R9. `install`, `project` and `profile import` print the refused items, the reason and the file, install nothing and exit with 1, also with `--yes` and `--dry-run`. `open`, `link` and the window step of `project` stop before asking the manager.
R10. Connector: `install_plan` answers `refused` and empty `items`; `open_in_app` answers `sent: false` and `refused`, and sends nothing. With an invalid policy both answer `error` and `problems`.

R15. Changes of what the AI loads follow it too. `profile <name>`, `profile --restore`, `profile import`, the profile that `project` offers and `library return` never turn on a refused item; those and `library store` never stash a required one, and `remove` never takes one out, in any AI. The message says which file decided. The whole change stops, with nothing done and exit 1, also with `--dry-run` or `--all`. For a profile it gives the `profile pin <id>` that keeps the item on. `project` leaves a required extra item out of what it offers to stash. An item that is required and refused at once may leave. An invalid policy stops the change (R4). `backup pull` brings the rest and leaves a refused item out (`git-backup.md` R22); `overlap` does not suggest taking out a required one (`cross-project-overlap.md` R15).
R16. Connector: `activate_profile` answers `refused` and `required`, with no `command`, for a profile the terminal would refuse. `search_catalog` and `recommend` answer from the same catalog without what an install would refuse (`withoutRefused`): an item or pack the policy refuses, or that brings a refused one along. `search_catalog` says only how many it left out (`hiddenByPolicy`), and when that was everything its message says the policy decided. `recommend` never turns on a refused item and never stashes a required one; it judges private items even when they are hidden from the AI. An invalid policy answers as in R10.
R17. `analyze <address>` ends with what `install` would answer here (`repoRefusals`): each catalog item of that repository, by `repo` or clone address, that a policy refuses, or the repository itself, by its owner, when it is in no item; an item curation blocked, with its note; and the problems of an invalid policy. With none of these it says nothing. The reading and the exit code stay the same (`core/analyze-outside-item.md` R1). A folder has no address, so no policy judges it. The policy has no field for a security level: the level only warns (R5).
R22. `rules install` and `rules remove` (`rules-and-instructions.md` R14) judge a rule by its name, as an item without an owner: a name in `forbidden.items`, or missing from `allowed.items` when `allowed` exists, does not install, and one in `required` is not removed. An invalid policy stops both (R4).
R20. `sandbox` reads the policies of its working folder and of the machine at every start of a connector, so a rule made after the install counts. The item is found by what the command runs (R21). A forbidden one does not start, with the reason and the file on stderr, which is where the AI shows a connector's errors; so does a program in no item when `allowed` exists (judged by its own name), any program when the policy is invalid (R4), and any when the catalog cannot be read. Without a policy the catalog is not read.

R21. A connector is judged by the catalog items it is linked to and by what it runs, whatever its name here: npm or PyPI package, image, repository, address, or the program with its arguments; what the install does not say is in the item's `connector` field, with the limits (`catalog-format.md` R23). The same reader (`commandRuns`) takes both commands to one form: `npx`, `npm exec`, `pnpm dlx`, `pnpx`, `yarn dlx`, `bunx`, `uvx`, `uv tool run`, `pipx run`, `deno run`, `docker run` and their options; the version, the case, the extension of the program on Windows, an npm alias and the registry's own file address do not count; it looks inside `sh -c`, `cmd /c`, `env`, `timeout`, `wsl`, `corepack`, `uv run`, `bun run`, a bridge such as `mcp-remote` and our own `sandbox`. The match is exact: a package whose name only looks like it is another one. A plugin answers for the connectors it brings. It holds in `install` and `rules` (by the item asked for), `library return`, `remove`, `remove --undo` (by the copy kept of a connector), `update`, profiles, `project`, `backup pull`, the restore from Drive, the start in the sandbox, `policy` and the manager. The message names the item and, when it has another one, the name it has here. What still gets through, because nothing in the command says it: a local copy of the program; a wrapper script or a tool that starts another command (`dotenv-cli -- npx …`); a variable in the command or in the address; an encoded command (`powershell -EncodedCommand`); and a fork published under another name.
R23. A change is judged by what it will really write or run, and once more right before it does. `checkChange` answers for the window and the terminal, for a switch, an update, a return, an undo and a profile: what our review blocked, what a policy refuses, what a policy requires, and what nobody can read. `claude plugin install` and `update` take what the marketplace has now, so a plugin is judged by that offer (`pluginOffer`), not by the version that is installed or that left: its folder in the marketplace or, with a pinned commit, that commit downloaded to a temporary folder and read there, where nothing of it runs. An offer that cannot be read (an npm package, a repository without a pinned commit, a bundle, no internet) is refused under a policy, with the reason; without one, our review goes by what the plugin ran before. A new version without the refused connector does update. A marketplace that `remove --undo` had to add leaves again when the plugin is refused, or when its version is not the one shown. Claude Code may read the marketplace again after the check, so what came in is read too, and a plugin that may not run is turned off before a session loads it. From the catalog, `install` judges the item asked for and its dependencies, not what is inside a plugin.

**Check and audit**
R11. `project --check` applies the policies to `specialist.json`, without reading the computer: it exits with 1 when a listed item or one of its dependencies is refused, a required one is not listed or a file is invalid. `--json` prints `{ version, ok, items, problems, warnings, policy }`.
R12. `policy` compares with the computer and lists **Falta** (required and not in Claude Code), **Desligado** (required, off or in the library), **Proibido instalado** (a catalog item refused in any AI present) and what is required and refused at once. It exits with 1 when any list has an item, and suggests the `install` command. Items with no link to the catalog are only counted. It never installs, enables, disables or removes. `--json` prints the audit.
R13. The audit has each file with its sha256, `ok`, the lists and the warnings (an id the catalog does not have; a required program, whose use cannot be checked). It has no date and shows the home folder as `~`, so equal inputs give equal files.

**Manager**
R14. The agent reads the machine's file on every use, never a project's: it does not know the folder. `buildPlan` gets it, so a plan with a refused item comes with `refused` and no items, and the window lists each with its reason and disables "Instalar". An invalid file comes in the plan as `policyProblem`. With the window key, `install`, `update`, `rollback` and enabling a refused item answer 403 `policy` with the reasons in both languages, no path, and nothing is queued; so do disabling and removing a required one, in any AI, and every one of them while the file is invalid. Turning off or removing a refused item is allowed. The toast says the reason. "Atualizar tudo" leaves the refused ones out, and "Desativar parados" the required ones.
R19. A profile, or going back, that would turn on a refused item or stash a required one shows why and cannot be confirmed; the job checks again when it runs. An item on the computer counts by one link, `createItemLinker`, in the window and in the terminal: the plugin id, the skill folder, the repository it was cloned from, the connector name or the agent file. A restore from Drive leaves a refused item out (`manager/drive-backup-and-export.md` R13a).
R18. The window marks an installed item "Proibido" ("Forbidden") or "Exigido" ("Required") in the list and in the drawer, which says what that means. With a new version out that may not come in (R23), the item says why, not "Clique em Atualizar"; a forbidden one has no button to update, roll back or turn on, in the list, in the drawer or in "Atualizar tudo", and the drawer says why next to the ones that are left (turn off, remove). The settings have "Catálogo privado e política da equipe": the address and the size of the private catalog, the policy file, what is missing (with "Instalar o que falta", which opens the plan), off or forbidden and installed, the problems of either, and the guide. Without them it says how to start.

## Files

- `packages/core/src/policy.ts:49` — `parsePolicy`; `:111` — `itemOwners`; `:146` — `policyRefusal`; `:204` — `refusedItems`; `:307` — `auditPolicy` (R2, R3, R6 to R8, R13)
- `packages/core/src/catalog-links.ts` — `buildMatchIndex`, `skillItem`; `packages/core/src/node/installed-links.ts` — `createItemLinker` (R19)
- `packages/core/src/node/policy.ts:31` — `findProjectPolicy`; `:66` — `loadPolicy`; `:77` — `PolicyError`; `:91` — `requirePolicy` (R1, R4)
- `packages/core/src/plan.ts:458` — `buildPlan` (R8)
- `packages/cli/src/policy.ts:20` — `cliPolicy`; `:31` — `printRefused`; `:51` — `stopBeforeManager` (R9); `:72` — `contextPolicy`; `:103` — `contextRefusals`; `:119` — `stopContextChange` (R15, R16); `commandRefusal` (R20)
- `apps/manager/src/shared/policy.ts:24` — `policyStops`; `:67` — `policyInfo`; `apps/manager/src/agent/policy.ts` — `createPolicy`, `PolicyRefused` (R14, R19); `apps/manager/src/interface/src/features/team/Policy.tsx` — `PlanPolicy`, `PolicyTag`, `TeamSection` (R14, R18)
- `packages/cli/src/commands/analyze.ts` — `printInstallAnswer` (R17)
- `packages/core/src/node/recommend.ts:155` — `recommend` (R16)
- `packages/cli/src/commands/policy.ts:31` — `printAudit`; `:60` — `machineSubject`; `:87` — `policy` (R12, R13)
- `packages/cli/src/commands/project.ts:81` — `check` (R11); `packages/cli/src/mcp/tools.ts:196` — `createTools` (R10)

- `packages/core/src/command-runs.ts` — `commandRuns`, `runnerCalls`: the only reader of commands, also for `analyze` and the pinning; `packages/core/src/connector-items.ts` — `connectorItems`, `itemsBehind` (R21)
- `packages/core/src/change-check.ts` — `checkChange`; `packages/core/src/node/plugin-offer.ts` — `pluginOffer`, `readPluginOffer` (R23)

## Tests

- `packages/core/test/plugin-offer.test.ts`, `apps/manager/tests/agent/plugin-update.test.ts` and `packages/cli/test/installed-in-terminal.test.ts` — R23: what an offer says, and the version that comes in as the one judged
- `packages/core/test/connector-items.test.ts`, `packages/core/test/known-connectors.test.ts` — R21: each way found around it, the near names that pass, and what still gets through

- `apps/manager/tests/agent/team-policy.test.ts` — R4, R14 and R19 with the real controller and server; `apps/manager/tests/interface/team-policy.test.tsx` — R14, R18 and R19 in the window
- `packages/core/test/policy.test.ts` — R1 to R8, R17 and the audit lists; `packages/core/test/recommend.test.ts` — R16
- `packages/core/test/installed-links.test.ts` — R19: each way an item is linked, also after it is stashed
- `packages/cli/test/policy.test.ts` — R4, R9 to R13, R15, R16, R19 and R20, with a fake home and a fake `executePlan`; the computer stays the same
- `packages/cli/test/analyze.test.ts` — R17: the same answer as the plan for each policy, a blocked item and an invalid file, on a local repository

## Known failures

- Decided on 2026-12-24, the conservative option in each: the owner check covers where the item really comes from (R7); a private item needs its id (R7); an id outside the catalog is a warning, so a new item does not stop every install, but a required one counts as missing.
- What R21 lists still gets through, and what the person does by hand goes through none of this. A skill or an agent copied under another name is not recognised: only connectors are judged by content.
- Without `--sandbox`, the AI starts a connector on its own and no policy is read then. Whoever edits the registered command can also take the launcher out of it (R20).
- An npm or PyPI package does not say who its owner is: to forbid it, use the id of the item.
- Outside this spec: the log of who installed what and when, planned after `manager/log.md`: a separate file, written only on the computer, off by default, exported by hand.
