# Install plan

> Status: ready · Area: core

## What it does

Builds the list of steps of each item, the prerequisites and the warnings, for one system. It runs nothing: the terminal and the manager receive the plan and each runs it in its own way. A fresh clone of a `repo` or `skilldir` item goes to the analyzed commit (`security.commit`, R25); without it, the clone takes HEAD. The `npx`, `bunx`, `pnpm dlx`, `uvx` and `uv tool install` lines of the catalog carry an exact version, which the build requires (`operations/catalog-validation.md` R16); the plan runs them as they are. The existing clone of the same address is reused as it is (R24, R26). The commit check on update is `manager/update-check.md` R23.

## Rules

R1. `buildPlan` resolves the dependencies, computes `torch` (`cuda` or `cpu`) and returns `ai`, `items`, `prereqs`, `prereqSteps`, `notices`, `warnings`, `installsClaude` and `refused`, what the `policy` option refuses: with any, `items` is empty (`team-policy.md` R8). It takes `ai` (an id of `INSTALL_AIS`; default `claude`, which gives the Claude Code plan of R3 to R13). With another AI, the `skill`, `mcp`, `plugin`, `mod` and `agent` items follow the recipe of `manager/manage-cursor-and-codex.md` R10 to R14, and the other kinds keep these rules.
R2. Each item comes out with a `status` (`install`, `manual` or `skip`) and an `ai`: the destination AI for `skill`, `mcp`, `plugin` and `mod`, `null` for the rest.
R3. `skip`: curation blocked the item (R27), the item has no version for the system (`os[sistema]` false), `one` has no command for it, or `sandbox` was asked and the connector cannot be limited (`sandboxed-connector.md` R13).
R4. `manual`: `open`, `info`, `rulefile` (`rules-in-catalog.md` R2), or `repo` without `all`, without `pipLocal` and with a message.
R5. `cmd`: one `shell` step per command, in the base folder. With `sandbox`, a connector gets the steps of `sandboxed-connector.md` R12.
R6. `one`: PowerShell with `-ExecutionPolicy Bypass` on Windows; `bash -c` on Mac and Linux. On Windows the line uses `win`; on Mac and Linux, `mac`.
R7. `one` with `brew` on Linux without Homebrew becomes a manual step with the instruction.
R8. `open`: on Windows it uses the `win` URL (or the `mac` one, if missing); on Mac and Linux, the `mac` one (or the `win` one). With a URL, there is an `open` step and the message "Abri a página do {nome}." followed by `msg` or, without `msg`, by "Baixe e instale por lá.". Without a URL, only that message. `info`: only the `msg`.
R9. `pip`: creates the folder, `uv venv --python 3.11 --allow-existing`, `uv pip install --torch-backend=auto <pkgs>` (`pipInstallCmd`, which the manager's update also uses, with `--upgrade`).
R10. `repo`: `git clone --depth 1 <url> <dir>` in the base folder, with `unlessExists` on the item's folder and `cloneOf` with the `url`; with an analyzed commit, the two steps of R25. Then, in the item's folder: `uv venv` if `venv`; `uv pip install --torch-backend=auto .` if `pipLocal`; one `shell` step per `all` command, with `{TORCH}` replaced. Finally the message: `msgWin` or `msg` on Windows; `msgMac` or `msg` on Mac and Linux.
R11. `skilldir`: `git clone --depth 1` into `skills/<dir>` of Claude Code's folder (`CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`), with `unlessExists` on that folder and `cloneOf` with the `url`; with an analyzed commit, the two steps of R25.
R12. On Windows, the `shell` steps of `cmd` and `repo.all` go through `winMcp` and `cmdQuotes`: `claude mcp add ... -- npx` gets `cmd /c` before `npx` and single quotes become double quotes. `pip` goes only through `cmdQuotes`. The `one` line goes through neither.
R13. A repeated `claude plugin marketplace add` in the same plan is skipped. The first one tolerates errors (`lenient`).
R14. The default base folder is `~/SpecialistAgent` (`BASE_DIR_NAME`), in the terminal and in the manager (`apps/manager/src/agent/env.ts:66`).
R15. `planNotices` builds the warnings without text (`k` and the items), only with the non-skipped items. The PC ones only come out with `pc` and only for items with environment `app` or `req.from`, by verdict: `no` ("Não rodam bem no seu PC" / "Won't run well on your PC"), `slow` ("No limite no seu PC" / "At the limit on your PC") and `none` ("Não sei se rodam no seu PC" / "Not sure they run on your PC"). An item with `selfUpdate: 1` (the program replaces itself with newer versions) gives one `updates` warning with its own `note`, which names the version the commands install and the author's switch. The app never turns the switch on by itself. `buildPlan` returns these warnings in `notices` and the text of each one in `warnings`, in the same order; `lang` (Portuguese by default) picks the language of the warnings, steps and reasons; `planWarnings` gives only the texts.
R16. Without `hasPrereq`, every prerequisite comes out with `found: null` and none counts as missing. The prerequisite steps are empty, except the Homebrew one of R20.
R17. Each item comes out with `why`: the item that pulled in the dependency, or `null` when the user chose it.
R18. `installsClaude` is only true when `hasPrereq('claude')` answers `false`. Without `hasPrereq`, it is always false.
R19. `prereqs` joins the `need` of the non-skipped items (R3), in the `PRE_ORDER` order (git, uv, node, ffmpeg, espeak, docker, claude); ids outside it come at the end. `prereqSteps` only covers the ones that came out with `found: false`.
R20. On Mac, a non-skipped item of type `one` whose `mac` line starts with `brew` puts the Homebrew install step in `prereqSteps` when `has('brew')` is false, even without a missing prerequisite. Without `has`, `has('brew')` is false.
R21. `tx` replaces the texts of the steps (`TXT`) and `prereqTx` those of the prerequisites. `localize` replaces the item only to generate the steps: the plan's `m` stays the original item.
R22. For every non-skipped item: security level `risk` (the reviewed one, or the automatic one without review) generates the `risk` warning, the first of the list ("A análise de segurança achou risco em" / "The security analysis found risk in"); `models` generates the one about multi-GB models; `gh.stars` lower than `starThreshold` generates the one about new projects, with the catalog's number in the text; `{TORCH}` in `i` or `run` generates the one about the PyTorch version (`cuda` or `cpu`); a private catalog item generates `private` and never the new project one (`private-catalog.md` R14).
R23. `{TORCH}` is only replaced in the `all` commands of `repo`. In `pip.pkgs` and `cmd.c` it stays literal.
R24. The plan checks no folder. The executor does (`packages/cli/src/install/execute.ts:77` and `apps/manager/src/agent/jobs.ts:103`), with `checkClone`, which reads `.git/config` without running git (in a worktree or submodule, `.git` is a file that points to the git folder; in a worktree, the config is that of the common folder, given by `commondir`): an `unlessExists` folder that is a clone of the `cloneOf` address (ignoring case, `.git`, a trailing slash or `git@`) is used as it is, without updating, and the step is skipped; a folder that exists and is not a clone of that address, or is not a clone, makes the step fail with the folder and the address in the message, without touching it.
R25. Analyzed commit (`pinnedCommit`): a `repo` or `skilldir` item whose `security.commit` is 40 lowercase hex and whose `i.url` is `https://github.com/<repo>` (any case, with or without `.git`) installs that commit. Right after the clone, in the item's folder, come `git fetch --depth 1 origin <security.commit>` and `git checkout --detach <security.commit>` (`checkoutSteps`), both with `afterClone` on that folder. Without `security.commit`, with a commit in another format or with another address (another owner, another host, a `/tree/…` path), there are no such steps and the clone takes HEAD. Only `repo` and `skilldir`: a plugin through a marketplace and a skill through `npx skills add` do not change. The update reuses `checkoutSteps` without `afterClone` (`planned/security-phase-2.md` R3), with `shallow: false` for a full clone: its fetch has no `--depth 1`, so the clone stays full and keeps its history. The plan adds these steps with `PIN_COMMITS` (on since the manager's status and update follow `security.commit`, `manager/update-check.md` R23 and `manager/install-update-toggle-remove.md` R6) unless `pinCommits` in the context says otherwise.
R26. An `exec` step with `afterClone` runs only when the `unlessExists` step of that folder ran in the same run; when that step was skipped (the folder already had the clone, R24), it is skipped too, so a folder that already existed does not change. When an `afterClone` step fails (the server no longer has the commit, the network dropped) or is cancelled, the executor removes that folder, which the same run had just cloned: no clone stays at a commit that was not analyzed, and the next install clones again instead of reusing it (R24). The terminal (`core/cli-install.md` R31) and the manager (`manager/job-queue.md` R8) follow it.
R27. Blocked item: `isBlockedItem` is true when `security.reviewed.blocked` is exactly `true` (curation, `operations/catalog-security.md` R2). `itemSteps` returns `{ status: 'skip', reason: TXT.blocked, steps: [] }` before any other check, in any AI and on any system; `TXT.blocked` is "bloqueado pela curadoria" ("blocked by curation" in the manager's `STEP_TX_EN`). In a pack or with dependencies only that item is skipped: it asks for no prerequisite and gives no warning (R15, R19), and the rest installs. `blockedNote` gives curation's reason (`security.reviewed.note`, `noteEn` in English when present). The site, the manager and the connector use these two helpers, never their own rule.
R28. `planWeight` sums the `tok` (`core/catalog-format.md` R21) of the non-skipped items and counts the ones without it (`{ tokens, unknown }`): what the plan adds to every conversation. The terminal prints it (`core/cli-install.md` R35); the window shows the same sum (`manager/install-plan-and-advanced-use.md` R23).
R29. A dependency that only skipped items asked for leaves the plan, with its own dependencies: with `--sandbox` on Windows, `godot-mcp` is skipped and Godot is not installed. One that the user chose, or that an item that installs needs, stays.

## Files

- `packages/core/src/plan.ts:158` — `itemSteps`
- `packages/core/src/filters.ts:77` — `isBlockedItem`; `:80` — `blockedNote` (R27)
- `packages/core/src/node/clone.ts:65` — `checkClone`, the folder that already exists in place of the clone
- `packages/core/src/plan.ts:281` — `planNotices`; `:305` — `planWarnings`
- `packages/core/src/plan.ts:441` — `buildPlan`
- `packages/core/src/prereqs.ts:12` — `neededPrereqs`; `:55` — `prereqSteps`
- `packages/core/src/catalog.ts:550` — `isNew`; `:553` — `securityLevel`
- `packages/core/src/types.ts:134` — type `Step`
- `packages/core/src/ai-recipe.ts:180` — `aiRecipe`, the recipe for every AI but Claude Code (R1)
- `packages/core/src/pinning.ts:164` — `pinnedCommit`; `:178` — `checkoutSteps`; `:10` — `PIN_COMMITS` (R25)
- `packages/cli/src/install/execute.ts:62` and `apps/manager/src/agent/jobs.ts:104` — `afterClone` in the executors (R26)
- `packages/cli/src/install/print.ts:63` — the terminal shows the `warnings`

## Tests

- `packages/core/test/core.test.ts:134` — plan per system, `repo` with `unlessExists` and `msgWin`/`msgMac`, repeated marketplace, `cmd /c` on Windows, `{TORCH}`, `why`, prerequisite order, `installsClaude`, Homebrew on Mac
- `packages/core/test/install-plan.test.ts` — an item skipped for lack of a command does not pull a prerequisite (R19); risk, `none`, PyTorch and new-project warnings with the catalog's limit, without skipped items (R15, R22)
- `packages/core/test/install-plan.test.ts` — `cloneOf` in `repo` and `skilldir` (R10, R11); `packages/core/test/clone-folder.test.ts`, `packages/cli/test/clone-folder.test.ts` and `apps/manager/tests/agent/install-plan.test.ts` — an existing folder of another address fails without changing, a clone of the same address is used, also in a worktree and in a submodule (R24)
- `packages/core/test/ai-recipe.test.ts` — `ai` on each item, the same plan with `ai: claude`, the Cursor and Codex recipe (R1, R2), and the analyzed commit on a Cursor `skilldir` clone (R25)
- `packages/core/test/pinning.test.ts` — R25: `repo` and `skilldir` with `security.commit` get the fetch and checkout after the clone; any case and `.git` in the address; without `security.commit`, with a short or flag-like commit, with another address or another install type, the plan is the HEAD one; with `pinCommits: false` the plan is the HEAD one too, and `PIN_COMMITS` is on; the update form without `afterClone`
- `packages/cli/test/pinned-clone.test.ts` — R25 and R26 with real git on a local repository (`file://`) with two commits: the fresh clone ends detached at the first one; a folder that already had the clone stays at the second; a commit the server does not have fails the item, removes the fresh clone and a retry clones again. `apps/manager/tests/agent/install-plan.test.ts` — R26 in the queue: fetch and checkout only after a fresh clone, skipped for an existing clone; a failed fetch removes the fresh clone and the next install clones again
- `packages/core/test/install-plan.test.ts` — R27: a blocked `repo`, a blocked item with no version for the system and a blocked skill for Cursor have no steps, with the reason in `tx`; a pack plan skips only the blocked item, without its prerequisite or warning. `packages/core/test/filters.test.ts` — `isBlockedItem` and `blockedNote`
- No test for `found: null` (R16).

## Known failures

None.
