# Files on disk

> Status: ready · Area: manager

## What it does

Map of everything the agent reads and writes on the computer. Everything lives in the home folder, without administrator rights. `SA_HOME` changes the home folder in the manager and in the agent paths (used in tests); `CLAUDE_CONFIG_DIR` changes Claude Code's.

## Rules

R1. Agent data in `~/.specialist-agent/`:

| Path | What it holds | Who writes it |
| --- | --- | --- |
| `agent.json` | secret code, generation, port, pid, version, start (mode 600) | `agent/state.ts` |
| `windows.json` | sha256 of the 20 window keys (mode 600) | `agent/server.ts` |
| `app-settings.json` | settings and `lastCheck` | `store.ts` |
| `registry.json` | what the app installed or the user marked | `store.ts` |
| `status.json` | status of each installed thing | `controller.ts` |
| `usage.json` | usage index by file and by day | `usage.ts` |
| `previous-versions.json` | versions to roll back to and skipped versions | `versions.ts` |
| `web.json` | skills taken to the web | `web.ts` |
| `catalog.json` | catalog downloaded from the website | `catalog.ts` and the terminal (`packages/cli/src/context.ts:67`) |
| `app-feed.json` | feed downloaded from the website | `catalog.ts` |
| `community.json` | community packs downloaded from the website (`community.md`) | `community.ts` |
| `tips.json` | community tips downloaded from the website (`operations/community-tips.md` R17) | `tips.ts` |
| `disabled/skills/` | folders of disabled skills | `claude.ts` |
| `disabled/mcp.json` | configuration of disabled connectors (mode 600) | `stashed-mcp.ts` |
| `trash/` | removed folders when the system has no trash | `system.ts` |
| `saved-settings.json` | the Claude Code hooks and permission rules switched off in the window, with their text: the only copy until they are switched back on (owner-only, `hooks-and-permissions.md` R6, R7) | the `specialist-context` library (`stashSetting`, `restoreSetting`), through `hooks.ts` |
| `logs/agent.log`, `.1` | log; over 1 MB, it becomes `.1` (`log.ts:7,20`) | `log.ts` |
| `account/account.json` | Google refresh token (mode 600) | `account/vault.ts` |
| `account/profile.json`, `account/device.json` | local profile and computer id | `account/local.ts` |
| `agent/versions/<v>/`, `agent/current.json`, `agent/start.mjs`, `agent/icon.*` | the installed agent, the loader and the shortcut icon | `update.ts` and `packages/cli` |
| `agent/trust/` | Sigstore's public trust root, to check the signature of a new version | `signing.ts` |

R2. Also in `~/.specialist-agent/`, written by other parts: `node/` and `bin/` (installers), `library/`, `removed/`, `profiles.json`, `controller.json`, `mcp-measurements.json` and `tool-filters.json` (context controller, in the core), `private-catalog/` (`private` command, `core/private-catalog.md` R5), `git-backup.json` and `git-backup/` (Git backup, `core/git-backup.md`) and `pro/` (`pro` command). `policy.json` is written by the person and only read (`core/team-policy.md` R1).
R3. Base folder, `~/SpecialistAgent/` by default: installed apps and models. `Para a web/` holds the skill `.zip` files. The `base` setting changes the folder (`apps/manager/src/agent/start.ts:84`, `rpc.ts:235`). An item removed from a disk other than the one of `~/.specialist-agent` goes to `.sa-trash/` next to it (see `install-update-toggle-remove.md`, R16).
R4. Claude Code files the agent reads: `~/.claude/plugins/installed_plugins.json`, `known_marketplaces.json`, the local marketplaces, `plugin.json`, `.mcp.json` and the connector files that `plugin.json` points to inside each plugin's folder (`apps/manager/src/agent/claude.ts:181-182`), `~/.claude/skills/`, `~/.claude/settings.json`, `~/.claude.json` and `~/.claude/projects/` (read only, for usage), plus `~/.claude/agents/` and the `.claude/agents/` of the project folders the usage log names (read to say where an agent comes from; a file only leaves them to the trash, after "Remover" and its confirmation: `usage.md` R19 and R21). For the "Hooks e permissões" tab (`hooks-and-permissions.md` R1), through the `specialist-context` library: the system's managed policy file (`managed-settings.json` in `/Library/Application Support/ClaudeCode/`, `/etc/claude-code/`, or `C:\Program Files\ClaudeCode\` and `C:\ProgramData\ClaudeCode\`), and, for each project folder the usage index knows (`usage.md` R23), its `.claude/settings.json`, `.claude/settings.local.json`, the front matter of its `.claude/skills/` and `.claude/agents/` and its project plugins; also the front matter of the skills and subagents of the user and of the installed plugins.
R5. Claude Code files the agent changes: `~/.claude/skills/` (moves folders on enable and disable); `~/.claude.json` and `~/.claude/settings.json` when the `claude` command does not exist. A profile with `tools` also writes there: `core/per-tool-profile.md` R5, R9. A hook or permission rule switched off or back on in the "Hooks e permissões" tab, after its confirmation, changes only that entry's text in `~/.claude/settings.json` or in a known project's `.claude/settings.json` or `.claude/settings.local.json`, through the library's `stashSetting` and `restoreSetting`; the text goes to and comes back from `~/.specialist-agent/saved-settings.json` (`hooks-and-permissions.md` R6, R7). The managed policy is never written, and a file that cannot be read is never rewritten (`hooks-and-permissions.md` R8).
R6. A file written by `writeJson` and `writeText` (`files.ts:62-68`) goes through the write of the `specialist-context` library (`writeText`, [files.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/files.ts#L114)): it goes to `<arquivo>.<pid>.sa-tmp`, is flushed to disk (`fsync`) and renamed, so the new file does not show up empty after a power cut; on Mac and Linux, the temporary file is created with the mode the file had (or the requested one), and the folder is flushed after the rename (a file system that refuses it is ignored). If the write or the `fsync` fails, the temporary file is removed, the old file stays and the error is raised. Before writing, temporary files of the same file older than 1 minute are removed (`<arquivo>.<pid>.sa-tmp` and the old name, `<arquivo>.<pid>.tmp`), left by a process that crashed. The terminal's catalog cache uses `<arquivo>.tmp`, without that cleanup (`packages/core/src/node/catalog.ts:41-46`). `agent.json`, `windows.json`, `account/account.json`, `agent/current.json` and `agent/start.mjs` go through the same write (`apps/manager/src/agent/state.ts:36`, `agent/server.ts:160`, `apps/manager/src/agent/account/vault.ts:18`, `update.ts:175`, `packages/cli/src/agent/installation.ts:82`); the loader writes `current.json` with its own temporary file, `fsync` and rename (`packages/cli/src/agent/paths.ts:64`) and, on Mac and Linux, then flushes the folder too, so the rename survives a power cut (Windows cannot flush a folder; a file system that refuses it is ignored).
R7. JSON that cannot be read counts as empty (the default of each file), except when the file is about to be rewritten. Before changing `~/.claude.json`, `~/.claude/settings.json` or `disabled/mcp.json`, the agent reads the file (`readJsonStrict`, `files.ts:29`). A read error that is not a missing file, JSON that `JSON.parse` refuses (including with a comment or a trailing comma) and a top level that is not an object make the step fail with the path in the log, and the file stays the same, byte for byte. A missing file counts as empty. A leading BOM is removed before `JSON.parse`.
R8. `specialist-agent agent uninstall` removes the shortcuts, the autostart and the `specialist-agent://` links, and deletes `agent/`, `node/` and the terminal command, only after the agent's process ended (`core/cli-open-and-agent.md`, R28). On Windows, `bin/` and `node/` go away about 2 seconds later, through a separate `cmd` that tries again for about 30 s while a file is still in use. With `--all-data`, it deletes the whole `~/.specialist-agent`, along with `disabled/`, `library/` and `pro/`. Before that, it refuses with exit 1, without stopping the agent or deleting anything, if the folder holds an item in the library, a skill in `disabled/skills/`, a connector in `disabled/mcp.json`, a hook or rule switched off in `saved-settings.json` (its only copy; a note this version cannot read counts too), a filter in `tool-filters.json`, `profiles.json`, or `trash/` or `account/` with content; an unreadable file counts as full. The message gives how many items are stashed, how many are disabled and how many hooks or rules are switched off, the `specialist-agent library return --all` command and, for the disabled ones, "ligue na janela" (enable them in the window) (`refusesRemoveAll`, `packages/cli/src/agent/installation.ts:475`; see `core/cli-open-and-agent.md`, R16). The base folder, `~/.claude/` and `~/.claude.json` stay; with `--all-data`, only the router connector and skill that the agent created are removed from them.
R9. Outside `~/.specialist-agent`, the agent installer writes (`packages/cli/src/agent/installation.ts:117-122`):

- Linux: `~/.local/share/applications/specialist-agent.desktop` and `specialist-agent-link.desktop`, `~/.config/autostart/specialist-agent-agente.desktop`, `~/.local/bin/specialist-agent` and, through `xdg-mime`, `~/.config/mimeapps.list`;
- Mac: `~/Applications/` (the app), `~/Library/LaunchAgents/` (autostart) and `~/.local/bin/specialist-agent`;
- Windows: shortcuts in the Start menu, on the desktop and in the Startup folder, and the HKCU keys `...\Uninstall\SpecialistAgent` and `Software\Classes\<protocolo>` (`packages/cli/src/agent/systems.ts:11,14`).
R10. `SA_HOME` applies in the manager (`apps/manager/src/agent/start.ts:62`) and in `packages/cli/src/agent/paths.ts:29`. The controller (`packages/cli/src/context-controller.ts:19`), `pro/` (`packages/cli/src/pro/repo.ts:20`) and the terminal's catalog cache (`packages/cli/src/context.ts:16`) always use the real home folder.
R11. Before rewriting `~/.claude.json` or `~/.claude/settings.json`, `writeConfig` (`files.ts:78`) keeps `<arquivo>.sa-bak` with the previous content and the same mode. The copy is created on the file's first write in each operation (a queue job or an agent call) and replaces the previous operation's copy; the other writes of the same operation do not touch it. A file that did not exist has no copy.
R12. Turning a connector on or off and, without the `claude` command, any other change to `~/.claude.json` or `~/.claude/settings.json` goes through `editConfig` (`files.ts:101`): it reads, changes and, right before replacing it, checks that it still has the text it read. If another program wrote to it in between, it reads again and redoes the change on the new file, up to 3 attempts; on the third, the step fails with the path in the log and the file stays as the other program left it, with no new `.sa-bak` copy.
R13. Files with a secret are written with mode 600: `agent.json`, `windows.json`, `logs/agent.log` (its `logs` folder with 700), `account/account.json` and `disabled/mcp.json` (`apps/manager/src/agent/state.ts:36`, `agent/server.ts:160`, `log.ts:53`, `apps/manager/src/agent/account/vault.ts:18`, `apps/manager/src/agent/claude.ts:226`). The others use the default mode: they hold no secret. On Windows the permissions of the user's home folder protect them. `disabled/mcp.json` and `trash/*.mcp.json` keep the connectors' environment and headers in plain text, as `~/.claude.json` does.
R14. The agent's JSON files carry `version` (1; `usage.json` 2) and English keys. The read keeps only that version and the known keys: a file of another version or format, such as one an older version saved with Portuguese keys, reads as empty and never stops the start. The file and folder names are English too; what an older version saved under a Portuguese name is never read, changed or removed. There is no migration (`planned/english-names.md` R25, R26) (`apps/manager/src/agent/store.ts:71`, `apps/manager/src/agent/web.ts:85`, `apps/manager/src/agent/versions.ts:177`, `apps/manager/src/agent/status.ts:17`, `apps/manager/src/agent/state.ts:24`).
R15. The app's own trash is `trash/` and the `.sa-trash/` of the base folder in use (`install-update-toggle-remove.md` R16), the `.sa-trash/` folders inside the user's and the known projects' `.claude/agents` (`settings.md` R20), plus the `.zip` files in `Para a web/` that no record of `web.json` lists. Nothing deletes them on its own: they may hold the user's removed apps and models. Settings shows their size and count (`trashInfo`, no key) and "Esvaziar" (Empty), which only runs after a confirmation in the window and with the window key (`emptyTrash`). It deletes each removed folder and each orphan `.zip` item by item (never `fs.rm`, which skips a path with an accent on the older Node 24), without blocking the agent; what is in use stays and the size after says so. A `.sa-trash` left in an old base folder is not seen.

## Files

- `apps/manager/src/agent/env.ts:42` — all manager paths
- `apps/manager/src/agent/files.ts:9` — JSON read; `:29` — read before rewriting; `:62` — write; `:78` — the `.sa-bak` copy; `:101` — read, change and rewrite with a check
- `apps/manager/src/agent/claude.ts:221` — disabled connectors and the changes to `~/.claude.json` and `settings.json`
- `apps/manager/src/agent/versions.ts:33` — versions file
- `apps/manager/src/agent/web.ts:72` — web file
- `apps/manager/src/agent/start.ts:195` — window keys file
- `packages/cli/src/agent/paths.ts:29` — installed agent paths
- `apps/manager/src/agent/own-trash.ts:65` — the app's own trash: size and emptying; `apps/manager/src/interface/src/features/settings/OwnTrashRow.tsx:10` — its Settings row
- `packages/cli/src/agent/installation.ts:561` — removing the agent; `:475` — the `--all-data` refusal

## Tests

- Each file is exercised in the tests of the feature that owns it, with a fake home folder (`apps/manager/tests/agent/*.test.ts`).
- `apps/manager/tests/agent/core.test.ts:468` — unreadable file is not rewritten, BOM, `.sa-bak`, mode kept and `disabled/mcp.json` with mode 600 (R6, R7, R11).
- `packages/cli/test/agent.test.ts:715` — Linux shortcuts, icon, remove without and with `--all-data`; `:813` — "remove --all-data does not delete what the user stashed": the refusal, also for hooks and rules switched off in `saved-settings.json` and an unreadable one (R8).
- `apps/manager/tests/agent/atomic-write.test.ts` — rename, temporary file removed on failure and orphan temporary file deleted on the next write, and `agent.json`, `windows.json`, `account/account.json` (mode 600 even over a file left with 644), `current.json` and `start.mjs` replaced whole (R6); `editConfig` with another program writing in between (R12); the library's `test/core/atomic-write.test.ts` covers the same in `specialist-context` and `packages/cli/test/atomic-write.test.ts`, the install and the loader (with the folder flushed after the rename on Mac and Linux).
- `apps/manager/tests/agent/base-folder-and-removal.test.ts` — "the app's own trash: Settings reads its size and only the button deletes it, with the orphan .zip files"; `apps/manager/tests/interface/base-folder-and-removal.test.ts` — the row asks before emptying (R15).
- `apps/manager/tests/agent/old-home-files.test.ts` — every agent file in the format an older version saved (Portuguese keys) reads as empty; with only the Portuguese file and folder names, none is read or changed, and the agent still starts (R14).
- Of R7, only the read before rewriting has a test.

## Known failures

- On Windows a folder cannot be flushed to disk: after a power cut, the rename of a written file may not have stuck and the file comes back whole with the previous content. A folder moved to another disk is flushed to disk before the source is removed, but without the folders' `fsync` there either (see `core/controller-library.md`, known failures).
