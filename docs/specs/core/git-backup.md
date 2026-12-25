# Backup in a Git repository

> Status: ready · Area: core

## What it does

`specialist-agent backup` sends the context controller's library and profiles to a Git repository of the user's own, brings them back on another computer and shows the history of the sends. Keys, tokens, `.env` files and paths with personal data never go. It carries the same content as the Drive backup (`manager/drive-backup-and-export.md`) and uses the installed `git` with the user's own login.

## Rules

**Shape**
R1. `backup <push|pull|history> [url]`. `push` and `pull` accept `--dry-run` and `--yes`; `pull` also `--different` (R28); `history` accepts `--all`. No action, an unknown one, an extra word or a flag of another action: usage error, exit 1.
R2. `git` is found in the PATH only, never in the current folder, and runs without a shell and without asking for a password in the terminal. The program keeps no user, password or token, and the only network request is git's own to the remote. Without `git`, or without `user.name` and `user.email` for `push`, it exits with 1 saying what is missing. The user's own hooks and commit signing apply. Nothing of the repository runs or changes a file on the way to the disk: its `.gitattributes` starts no filter (Git LFS, for example), a global `core.hooksPath` that is a relative folder is not followed, and submodules are left alone.
R3. The address comes from the argument the first time and is kept in `~/.specialist-agent/git-backup.json` (`version`, `remote`, `branch`, `seen`, the last commit this computer sent or brought, and `had`, what of it was in the library here and was not removed since, and `others`, what of it is another version of what is here, with the hash of its record and files, R28). Accepted: `https://host/path`, `ssh://[user@]host/path`, `git@host:path` and a folder with its full path. Refused: `http://`, credentials, a query or a known key format in the address, `ssh://` with a password, a leading `-`, `ext::` and any other form. An address different from the kept one is an error. The branch is the one the remote uses; an unreadable file is an error and is not rewritten.
R4. The working copy is `~/.specialist-agent/git-backup/`. It is only a cache: each command puts it back to what the remote has, and clones it again if it is missing. Until the user confirms, only it changes.

**What goes**
R5. The repository holds `manifest.json` (`version: 1`, `stored`, `keyOrders`), `profiles.json`, `library/<ai>/<kind>/<name>` and a `.gitattributes` with `* -text`; the person's own one keeps every line, and gets at its end a `-text` line for each of these three. A repository with more than 50,000 files of the backup is `too-big`. Active profiles, measurements, the account, the catalog and what the controller created do not go.
R6. The content is the one `buildBackup` makes for Drive (`manager/drive-backup-and-export.md` R4 to R9a): an item in the AI's own file, outside the home folder, with a secret file, a known key format or a link is left out with its reason; a connector goes without any value inside its objects (`env`, `environment`, `headers`); the home folder becomes `~`. The limit is 20 MB and 3,000 items in all (`same-name-in-copies.md` R4).
R7. Before anything leaves, every file is checked once more, binary and UTF-16 ones too, for a known key format and for a generated-looking value given to a name that says secret (`API_KEY=…`, `"clientSecret": "…"`). A match leaves the whole item, or `profiles.json`, out. An example value (`your-key`) or a variable reference does not count.
R8. In a connector, a value that only its name tells is secret is also masked: `--token` and its value in separate arguments, a header argument, a nested field such as `oauth.clientSecret`. The Drive backup gets this too.
R9. `.git` and `node_modules` inside an item do not go and do not take it out.

**Send**
R10. `push` refuses a public repository: it asks the https address for its references without any login, and an answer means anyone can read it. For the ssh addresses of GitHub, GitLab, Bitbucket and Codeberg it asks the https form. When it cannot tell, the plan says so.
R11. It refuses, changing nothing: an unreadable library, a remote with commits and no `manifest.json` of ours, and a remote whose last commit is not the `seen` one. In this last case the user runs `backup pull` first, so a send never drops what another computer sent.
R12. The plan shows what goes in, what goes out, what changes (naming each item and saying that this computer's version replaces the one in the repository, even if another computer sent it), what is left out and why, what stays and why (R23), the connector fields that go empty, and every file with its size. With nothing new it says so and exits with 0. What each computer works out by itself (the description, the tags, the size and the catalog link of an item) is not compared: two computers with the same items send nothing in turn.
R13. Then it asks `[s/N]`. `--yes` skips the question; `--dry-run` and a no change nothing and exit with 0; with no terminal and no `--yes` it exits with 1.
R14. Confirmed, the backup in the repository becomes equal to the send plus what R23 keeps, in one commit with the user's git identity: `backup: <n> items, <m> profiles`, and one line per item (`+`, `-` or `~`) in the body. The push is never forced. If it fails, git's message is shown, the exit is 1, the working copy goes back to the remote's state and the next `push` tries again.
R23. What the repository has and this send does not goes out only when the person removed it here: it was here at the last send or pull, it is no longer in the library nor in the AI, and neither a policy nor curation refuses it now. Anything else stays with its record and files as they are, and the plan says why in one line:
- it is here and cannot go (R6, R7, or an id that is in no catalog here): the copy sent before stays, nothing new goes, and the reason names neither the secret nor its file;
- it went back to the AI with `library return` and is still there, on or off; an AI configuration that cannot be read counts as still there;
- a policy does not allow it here, or curation blocked it;
- it did not come into this library: its AI is not here, it was already in the AI's own folder, or it was refused as unsafe.

The same goes for `profiles.json`. What is not of the backup (a README, a submodule, a link, also inside `library/`) is not read nor touched, and the plan names it as kept; one in the very place of a file of the send goes out by name. An item that is here and is of the private catalog always goes out (R20).

R27. Two items of one name are two in the repository, each with its record and its file, and a send takes out only the one the person took out here: `same-name-in-copies.md` R1, R2 and R5.

**Bring**
R15. `pull` reads the repository as something a stranger wrote and uses the import of the Drive restore: an item with a path outside the library or the home folder is refused and the others go on. Links are never followed. The records are the ones the library itself reads (`backupManifestFromDisk`), written again before anything judges them: the plan, the policy, the risk warning and the import see the same ones, whatever the shape in the file.
R16. The plan lists each item: comes in, already here, another version is already here (R28), its AI is not here, or refused; what `profiles.json` does; and, for each connector that comes in, what it runs, connects to or sends, whatever AI wrote it (the variables and headers with a value, the command as a text or a list, `url`, `httpUrl`, `serverUrl` and every other field, `connectorRuns`), and the fields to fill in. A name or a field with a space, a quote or a `=` in it is quoted, and the plan also gives the name the connector gets in the AI when its id says another one. What is shown is read from the file the import takes, by the same path on the same disk. A connector that would come in and cannot be shown stops the pull (`invalid`), and so do two files that differ from a connector's only in case or in how an accent is written. Every text of the repository or of git (names, commands, errors, messages) shows a control, direction or invisible character, and one that only looks like a space, as its code (`<U+001B>`), in the terminal and in the window.
R26. After the yes and before the library changes, the import runs once more in simulation over the same files: an item that was not going to come in, or a connector that is not exactly one the plan showed, stops everything with `invalid` and nothing is written.
R17. Nothing local is replaced or deleted. The items go to the library, out of the context, and come back with `library return`; the router and the connector are created in the AIs that got items. A refused or failed item makes the exit 1. After a complete pull the commit becomes the `seen` one, also when there was nothing new.
R24. A copy always names Claude Code's usual places (`~/.claude/…`, `~/.claude.json`), whatever `CLAUDE_CONFIG_DIR` says here, and a pull puts them in the folder of this computer. The same holds for VS Code (`~/.copilot`), Gemini CLI (`~/.gemini`), Windsurf (`~/.config/devin`, another folder on Windows) and OpenCode (`~/.config/opencode`), and an OpenCode connector comes back to the file and the key this computer uses (`recordHere`). The Drive backup does the same. A folder outside the home is not in the copies: its items are left out, and a pull refuses the Claude Code ones.
R28. A pull compares by content (`same-name-in-copies.md` R3, R4): another version of what is here stays out by name, and the exit is 0; `--different` brings it as one more item. The next send from here takes its place only when it is the very version noted, and the plan and the commit name it (`same-name-in-copies.md` R6, R7).

**History**
R18. `history` makes no network request: the last 20 sends, or all with `--all`, with date, short hash, subject and item lines. Without a backup it says so and exits with 0.
R19. Only `backup push` runs `git push`; no other command calls this code.

**Private catalog and team policy**
R20. `push` leaves out, listed as private, an item of the private catalog (`private-catalog.md`), by its link, its name or its folder. One linked to an id that is in no catalog here is not sent either, listed with that reason, because its private catalog may have been removed; a copy of it already in the repository stays (R23). `profiles.json` goes without the pins, list entries, tools and profiles that name a private item or pack, and the key orders without its connectors; the plan says how many entries. An item an older send carried goes out of the repository, and the commit message does not name it. The private catalog's folder and the policy files are never read into a send.
R21. When the private catalog is on this computer and has a problem, `push` stops with exit 1: what is private is not known. A `profiles.json` that is not JSON is left out.
R22. `pull` follows the policies of the open project and of the machine (`team-policy.md`): a refused item does not come in, is listed with its reason and file, and makes the exit 1; the others go on. It is judged by the id the copy gives and by the one its names have in this computer's catalog: its own, its file's and, in a connector, the one it gets in the AI; a connector also by what its configuration in the copy runs (`team-policy.md` R21). A connector whose own name is not the one it would get in the AI is refused with that reason, and so is any other item whose id is not the one of the folder or file it would be written to. What the copy says an item is (`catalogId`) serves only to refuse it: the library keeps the id its names have in this computer's catalog, and a connector's description is what its file runs. An invalid policy stops `pull`, also with `--dry-run`, before anything is read from the repository. `push` reads them for R23 and stops in the same way; `history` does not.
R25. `pull` follows the security rules of an install (`install-plan.md` R22, R27), judging as in R22: an item curation blocked does not come in, is listed with curation's note and makes the exit 1; one with level `risk` comes in, named in the same warning `install` shows.

## Files

- `packages/core/src/node/git-backup.ts` — `planPush`, `applyPush`, `planPull`, `applyPull`, `gitBackupHistory` and `gitBackupConfig`, which the terminal and the manager's window share (`manager/git-backup-screen.md`); the address, the public check and the last gate for secrets
- `packages/core/src/node/drive-backup.ts` — the content and the restore, shared with Drive; `packages/core/src/backup/secrets.ts` — the detectors and the connector cleaning; `packages/core/src/backup/private.ts` — what is private (R20)
- `packages/cli/src/commands/backup.ts` — the plan, the question and the messages; `packages/cli/src/help-tools.ts` — its help

## Tests

- `packages/core/test/git-backup.test.ts` — addresses; the public check; secrets in text, UTF-16, binary, assignments, file names and connector fields, looked for in the whole history of a real bare repository; two computers sending and bringing, byte for byte; a send somebody got ahead of; each refusal; a manifest that points outside; the private catalog, looked for in the whole history, a removed one, an item that became private, and a pull under a policy (R20, R22); a blocked item and one with a risk (R23, R25); what stays and what goes out, with two computers of different policies sending in turn (R23); a moved Claude Code folder, both ways (R24); two items of one name (`same-name-in-copies.md`, R12, R27, R28); a submodule, links, other files and the person's `.gitattributes` (R5, R23)
- the same file, `a repository written by a stranger` — filters and hooks that would run, a connector with hidden parts, terminal codes (R2, R16); tricks to bring a connector in unseen, in each AI, compared with what is in the library after the pull (R15, R16); a plan that no longer says what comes in (R26)
- `packages/core/test/backup-secrets.test.ts` — the connector cleaning (R8)
- `packages/cli/test/backup.test.ts` — the real program: plan, question, exit codes and history; the private catalog left out, an unreadable one, an invalid policy, and a refused item that stays in the repository; the lines of what changes and what stays, in both languages (R12, R20 to R24); another version here, with and without `--different` (R28)

## Known failures

- A secret with no known format, no telling name or in a sentence gets through. The plan lists each file before the question, and the repository must be private.
- A secret inside a remote connector's address path (`https://host/s/<secret>`) is not recognized.
- An item with a large `node_modules` or `.git` counts them toward the 20 MB, although they do not go.
- An item sent before it became private stays in the repository's older commits.
- Text the person wrote (a profile's description, a file of a public item) may mention a private name: only ids and names in their own fields are looked at.
- When two computers have different copies of an item, or their own `profiles.json`, the last one to send replaces the other's in the repository, as the plan says; its history keeps it.
- With `CLAUDE_CONFIG_DIR` outside the home folder, the Claude Code items do not go nor come (R24).
- Codex connectors and plugin switches stay in the AI's own file, so they are listed as left out.
- The executable bit of a script is not kept on Windows.
- Outside this spec: merging two `profiles.json`, bringing an old commit and changing the remote (delete `git-backup.json` to start over).
