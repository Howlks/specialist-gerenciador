# Install, update, enable, disable and remove

> Status: ready · Area: manager

## What it does

Builds the steps of each action and puts them in the queue. The install plan comes from the core (`packages/core/src/plan.ts`). The other actions depend on the type of the installed thing. Install and update take the HEAD of the third-party repository and the security seal blocks nothing here. The core can take a fresh clone to the analyzed commit (`core/install-plan.md` R25, R26), but that stays off (`PIN_COMMITS`) until the status and the update follow `seg.commit`: on a detached clone the status compares with the remote HEAD and shows `atualizar` forever, and `git pull --ff-only` fails. The update by commit, which turns it on, and blocking come with `planned/security-phase-2.md` (R3, R13) and, for marketplace plugins, `planned/install-from-web.md` R1.

## Rules

R1. Install: the first step creates the base folder. Then come the missing prerequisites and, per item, a header and its steps. An item with no version for the system (`skip`) stays out.
R2. A step with `sudo` or with the Homebrew installer does not run in the window: it becomes "copie e rode no terminal" (copy and run in the terminal).
R3. `plan` returns the plan without the functions, for the window to show before confirming. It carries items, prerequisites, the core warnings (type and ids, `planNotices`), `torch` and base folder.
R4. Update plugin: `claude plugin marketplace update <mkt>` (3 min) and `claude plugin update <id> --json` (5 min). Marketplaces `builtin` and `skills-dir` skip the first one. If the first one fails (or `claude` is missing), the step fails with its output and `plugin update` does not run.
R5. If the marketplace asks to run a command, the job stops and shows the command and the sha256. The agent accepts only the sha256 it showed: with it, the step runs again with `--accept-command <sha256>`; with any other text or without the acceptance, the step fails (`job-queue.md` R21).
R6. Update skill: `git -C <pasta real> pull --ff-only`. Folder with a remote: `git -C <pasta> pull --ff-only`, without resolving the link. Then, `pip` item: `uv pip install --upgrade --torch-backend=auto <pkgs>`, the same command as the install (`pipInstallCmd`, `packages/core/src/plan.ts:40`): `<pkgs>` is the catalog's shell fragment, with the Windows quotes, as in `core/install-plan.md` R9 and R12; `repo` item: the item's `shell` and `exec` steps that are not `git`, with the PC's `torch`.
R7. Update app: `npm install -g <pacote>@latest` (npm) or the item's install steps, with the PC's `torch`, as in R6.
R8. Before updating, the agent saves the version in use (see `rollback-skip-whats-new.md`).
R9. Enable and disable plugin: `claude plugin enable|disable <id> --json`. Without `claude`, it writes `enabledPlugins[id]` in `~/.claude/settings.json`.
R10. Disable skill: moves the folder to `~/.specialist-agent/disabled/skills`. Enable: moves it back. If the destination already exists, the step fails. On another disk, the folder is copied to a hidden folder next to the destination (`.<nome>.<pid>.<n>.sa-movendo`, which does not show in the skills list), renamed and only then is the source removed; if the copy fails, nothing stays at the destination, the source stays whole and the next attempt does not find the destination taken (`mover`, see `core/controller-library.md`, R7). If the folder went whole to the destination but the source was not removed (on Windows, a terminal open in it), the step fails with a line in the log, in Portuguese or English, that says the skill is whole at the destination and asks to delete the source by hand.
R11. Disable connector: saves the configuration in `~/.specialist-agent/disabled/mcp.json` (mode 600 on Mac and Linux) and runs `claude mcp remove <nome> -s user`. If the command fails, the saved copy is undone. Enable: `claude mcp add-json -s user <nome> <json>` and removes the copy.
R12. Without `claude`, enabling and disabling a connector edit `mcpServers` in `~/.claude.json`.
R13. Remove plugin: `claude plugin uninstall <id> --json`. Connector: runs `claude mcp remove` (without `claude`, edits `~/.claude.json`) and, only if that worked or the connector was not enabled, removes the saved copy: a failure keeps the copy and the step fails. Skill and folder: trash. A folder in the base folder can only be removed (`can.remove`) or updated (`can.update`) when it is linked to a catalog item; the others have no buttons, even a git repository with a remote. npm: `npm uninstall -g`.
R14. An app without npm can be removed, with nothing deleted by the agent: on Windows, a step opens the apps list (`ms-settings:appsfeatures`) and a note says what to do; on Mac (drag to the Trash) and on Linux (app or package manager), only the note, which does not say it opened anything. The confirmation in the window follows the system: only the Windows one says it opens the list, and the one for an npm app cites `npm uninstall -g`. "Já tenho" (I have it): only removes the mark.
R15. The last step of every removal removes the item from `registry.json`. It only runs if the steps before it, on the same item, worked. A thing without a catalog item does not change `registry.json`.
R16. Trash: Windows through the system Recycle Bin (PowerShell), only when it keeps the item; with a disk that is not fixed, the Recycle Bin turned off on the disk or by policy, its configuration that could not be read or the item as large as it or larger, nothing is deleted and the folder goes straight to the agent's own folder; Linux through `gio trash`; Mac through `~/.Trash`. If it fails, the folder goes to `~/.specialist-agent/lixeira/<data>-<nome>`. That own folder only renames, never copies: with the item on another disk, it goes to `.sa-lixeira/<data>-<nome>` next to it, on the same disk (name with a dot: it stays out of the list), and the removal works at once, without using space on the system disk. If the rename fails (on Windows, a program open in the folder), the removal fails and nothing is touched. When the folder stays in the own folder or in `.sa-lixeira`, the step works and leaves in the job log a warning line (`!`) with the path where it stayed, which says to delete it from there to free the space; the remove-folder and remove-skill confirmations warn that this can happen and that the job says where. Showing and cleaning those folders outside the job is `files-on-disk.md`'s. While the trash waits for PowerShell or `gio`, the agent keeps answering. That program runs through the agent's executor, in the job: cancelling the removal kills it and the folder stays where it was (`job-queue.md` R13).
R17. `toggle`, `remove` and `update` of a thing without the action's permission (`can`) return `null` and nothing goes into the queue; in an `update` with several things, those without `can.update` stay out.
R18. Before changing `~/.claude.json`, `~/.claude/settings.json` or `disabled/mcp.json`, the agent reads the file. If it cannot be read, the step fails with a line in the log that cites the path, nothing is written and the connector or the plugin stays as it was. Before rewriting the first two, it keeps the copy `<arquivo>.sa-bak` (see `files-on-disk.md`, R7 and R11). If another program writes to the file between the read and the write, the change is redone on the new file (R12 there).

## Files

- `apps/manager/src/agent/ops.ts:57` — install plan
- `apps/manager/src/agent/ops.ts:93` — update, enable, disable and remove steps
- `apps/manager/src/agent/claude.ts:259` — plugin; `:292` — skill; `:301` — connector; `:319-322` — `~/.claude.json` without `claude`
- `apps/manager/src/agent/system.ts:237` — trash; `:111` — the Windows Recycle Bin script; `:223` — own folder and `.sa-lixeira`
- `apps/manager/src/agent/rpc.ts:134` — the `plan`, `install`, `update`, `toggle`, `remove` calls
- `apps/manager/src/agent/scanner.ts:70` — permissions (`can`) of each type
- `apps/manager/src/interface/src/state/derived.ts:113` — the text of the remove confirmation, by type and by system
- `apps/manager/src/agent/jobs.ts:208` — queue: a step that fails skips the rest of the item

## Tests

- `apps/manager/tests/agent/core.test.ts` — disable skill and connector and restore them the same; removing a connector whose `claude mcp remove` fails keeps the saved copy (R13); a step with a password becomes "copie e rode" (copy and run); plan in English; `:468` — unreadable file is not rewritten, `.sa-bak` copy and `disabled/mcp.json` with mode 600 (R11, R18).
- `apps/manager/tests/agent/atomic-write.test.ts` — moving the skill folder to another disk with a copy that fails midway, the copy in progress out of the folders list, and the source that is not removed after the copy, with the log line in both languages (R10).
- `apps/manager/tests/agent/install-plan.test.ts` — updating an app with `{TORCH}` uses `cuda` on an NVIDIA PC (R7); the plan carries the core warnings (R3); updating a `pip` folder runs the install's command, with the Windows quotes (R6).
- `apps/manager/tests/agent/agent.test.ts:221` — with the trash waiting for the system, the other calls answer (R16).
- `apps/manager/tests/agent/base-folder-and-removal.test.ts` — with the folder on another disk, on Linux and Mac, it goes to the `.sa-lixeira` next to it, without a copy; a folder in use is not touched; the Windows Recycle Bin checks disk, policy, configuration and size before deleting; the trash returns where the folder stayed, and the remove step puts in the log, in both languages, the line with that path (R16); base folder entry outside the catalog, even a repository with a remote, without `can.remove` or `can.update` (R13); app without npm removable, with the steps and notes of each system (R14); `update` without `can.update` does not go into the queue (R17).
- `apps/manager/tests/interface/base-folder-and-removal.test.ts` — the remove-app confirmation on each system and language (R14); the remove-skill and remove-folder confirmations warn about the app's folder (R16).
- `apps/manager/tests/interface/app.test.tsx` — installing from Discover through to the Fila (Activity) screen; enable and disable with the item busy.
- `apps/manager/tests/agent/status-and-versions.test.ts` — a marketplace that did not update stops before `plugin update` (R4).
- No test for `toggle` and `remove` with a false `can` nor for a removal that fails before leaving `registry.json`.

## Known failures

- The update of a skill or folder runs `git pull --ff-only`, which fails on a clone at a detached commit (`core/install-plan.md` R25). The install does not make such clones while `PIN_COMMITS` is off; the update by `seg.commit` is `planned/security-phase-2.md` R3, which turns it on.
