# Install plan

> Status: ready · Area: core

## What it does

Builds the list of steps of each item, the prerequisites and the warnings, for one system. It runs nothing: the terminal and the manager receive the plan and each runs it in its own way. No step pins a commit, version or hash yet: the clone takes HEAD and `npx`/`uvx` take the latest version; the existing clone of the same address is reused as it is (R24). Pinning `seg.commit`, exact versions and the commit check on update are `planned/security-phase-2.md` R2 to R4.

## Rules

R1. `buildPlan` resolves the dependencies, computes `torch` (`cuda` or `cpu`) and returns `ai`, `items`, `prereqs`, `prereqSteps`, `notices`, `warnings`, `installsClaude`. It takes `ai` (`claude`, `cursor` or `codex`; default `claude`, which gives the Claude Code plan of R3 to R13). With `cursor` or `codex`, the `skill`, `mcp`, `plugin` and `mod` items follow the recipe of `planned/manage-cursor-and-codex.md` R10 to R14, and the other kinds keep these rules.
R2. Each item comes out with a `status` (`install`, `manual` or `skip`) and an `ai`: the destination AI for `skill`, `mcp`, `plugin` and `mod`, `null` for the rest.
R3. `skip`: the item has no version for the system (`os[sistema]` false) or `one` has no command for it.
R4. `manual`: `open`, `info`, or `repo` without `all`, without `pipLocal` and with a message.
R5. `cmd`: one `shell` step per command, in the base folder.
R6. `one`: PowerShell with `-ExecutionPolicy Bypass` on Windows; `bash -c` on Mac and Linux. On Windows the line uses `win`; on Mac and Linux, `mac`.
R7. `one` with `brew` on Linux without Homebrew becomes a manual step with the instruction.
R8. `open`: on Windows it uses the `win` URL (or the `mac` one, if missing); on Mac and Linux, the `mac` one (or the `win` one). With a URL, there is an `open` step and the message "Abri a página do {nome}." followed by `msg` or, without `msg`, by "Baixe e instale por lá.". Without a URL, only that message. `info`: only the `msg`.
R9. `pip`: creates the folder, `uv venv --python 3.11 --allow-existing`, `uv pip install --torch-backend=auto <pkgs>` (`pipInstallCmd`, which the manager's update also uses, with `--upgrade`).
R10. `repo`: `git clone --depth 1 <url> <dir>` in the base folder, with `unlessExists` on the item's folder and `cloneOf` with the `url`. Then, in the item's folder: `uv venv` if `venv`; `uv pip install --torch-backend=auto .` if `pipLocal`; one `shell` step per `all` command, with `{TORCH}` replaced. Finally the message: `msgWin` or `msg` on Windows; `msgMac` or `msg` on Mac and Linux.
R11. `skilldir`: `git clone --depth 1` into `~/.claude/skills/<dir>`, with `unlessExists` on that folder and `cloneOf` with the `url`.
R12. On Windows, the `shell` steps of `cmd` and `repo.all` go through `winMcp` and `cmdQuotes`: `claude mcp add ... -- npx` gets `cmd /c` before `npx` and single quotes become double quotes. `pip` goes only through `cmdQuotes`. The `one` line goes through neither.
R13. A repeated `claude plugin marketplace add` in the same plan is skipped. The first one tolerates errors (`lenient`).
R14. The default base folder is `~/SpecialistAgent` (`BASE_DIR_NAME`), in the terminal and in the manager (`apps/manager/src/agent/env.ts:66`).
R15. `planNotices` builds the warnings without text (`k` and the items), only with the non-skipped items. The PC ones only come out with `pc` and only for items with environment `app` or `req.from`, by verdict: `no` ("Não rodam bem no seu PC" / "Won't run well on your PC"), `slow` ("No limite no seu PC" / "At the limit on your PC") and `none` ("Não sei se rodam no seu PC" / "Not sure they run on your PC"). `buildPlan` returns these warnings in `notices` and the Portuguese text of each one in `warnings`, in the same order; `planWarnings` gives only the texts.
R16. Without `hasPrereq`, every prerequisite comes out with `found: null` and none counts as missing. The prerequisite steps are empty, except the Homebrew one of R20.
R17. Each item comes out with `why`: the item that pulled in the dependency, or `null` when the user chose it.
R18. `installsClaude` is only true when `hasPrereq('claude')` answers `false`. Without `hasPrereq`, it is always false.
R19. `prereqs` joins the `need` of the non-skipped items (R3), in the `PRE_ORDER` order (git, uv, node, ffmpeg, espeak, docker, claude); ids outside it come at the end. `prereqSteps` only covers the ones that came out with `found: false`.
R20. On Mac, a non-skipped item of type `one` whose `mac` line starts with `brew` puts the Homebrew install step in `prereqSteps` when `has('brew')` is false, even without a missing prerequisite. Without `has`, `has('brew')` is false.
R21. `tx` replaces the texts of the steps (`TXT`) and `prereqTx` those of the prerequisites. `localize` replaces the item only to generate the steps: the plan's `m` stays the original item.
R22. For every non-skipped item: security level `risco` (the reviewed one, or the automatic one without review) generates the `risco` warning, the first of the list ("A análise de segurança achou risco em" / "The security analysis found risk in"); `models` generates the one about multi-GB models; `gh.estrelas` lower than `limiteEstrelas` generates the one about new projects, with the catalog's number in the text; `{TORCH}` in `i` or `run` generates the one about the PyTorch version (`cuda` or `cpu`).
R23. `{TORCH}` is only replaced in the `all` commands of `repo`. In `pip.pkgs` and `cmd.c` it stays literal.
R24. The plan checks no folder. The executor does (`packages/cli/src/install/execute.ts:77` and `apps/manager/src/agent/jobs.ts:103`), with `checkClone`, which reads `.git/config` without running git (in a worktree or submodule, `.git` is a file that points to the git folder; in a worktree, the config is that of the common folder, given by `commondir`): an `unlessExists` folder that is a clone of the `cloneOf` address (ignoring case, `.git`, a trailing slash or `git@`) is used as it is, without updating, and the step is skipped; a folder that exists and is not a clone of that address, or is not a clone, makes the step fail with the folder and the address in the message, without touching it.

## Files

- `packages/core/src/plan.ts:82` — `itemSteps`
- `packages/core/src/node/clone.ts:61` — `checkClone`, the folder that already exists in place of the clone
- `packages/core/src/plan.ts:182` — `planNotices`; `:203` — `planWarnings`
- `packages/core/src/plan.ts:272` — `buildPlan`
- `packages/core/src/prereqs.ts:12` — `neededPrereqs`; `:47` — `prereqSteps`
- `packages/core/src/catalog.ts:260` — `isNew`; `:263` — `securityLevel`
- `packages/core/src/types.ts:132` — type `Step`
- `packages/core/src/ai-recipe.ts:118` — `aiRecipe`, the Cursor and Codex recipe (R1)
- `packages/cli/src/install/print.ts:63` — the terminal shows the `warnings`

## Tests

- `packages/core/test/core.test.ts:134` — plan per system, `repo` with `unlessExists` and `msgWin`/`msgMac`, repeated marketplace, `cmd /c` on Windows, `{TORCH}`, `why`, prerequisite order, `installsClaude`, Homebrew on Mac
- `packages/core/test/install-plan.test.ts` — an item skipped for lack of a command does not pull a prerequisite (R19); risk, `none`, PyTorch and new-project warnings with the catalog's limit, without skipped items (R15, R22)
- `packages/core/test/install-plan.test.ts` — `cloneOf` in `repo` and `skilldir` (R10, R11); `packages/core/test/clone-folder.test.ts`, `packages/cli/test/clone-folder.test.ts` and `apps/manager/tests/agent/install-plan.test.ts` — an existing folder of another address fails without changing, a clone of the same address is used, also in a worktree and in a submodule (R24)
- `packages/core/test/ai-recipe.test.ts` — `ai` on each item, the same plan with `ai: claude`, the Cursor and Codex recipe (R1, R2)
- No test for `found: null` (R16).

## Known failures

None.
