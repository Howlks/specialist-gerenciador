# Roll back, skip version and what's new

> Status: ready · Area: manager

## What it does

Before each update, the agent saves the version in use. With that the user can roll back to it. It is also possible to hide the notice for a specific version and read what's new before updating.

## Rules

R1. Before updating, it saves per thing: git commit, version (except `latest`), npm package, pip versions (`uv pip freeze`, 30 s, only the item's packages) and the plan's `SA-` code.
R2. With no commit, version or pip, nothing is saved.
R3. It saves up to 5 versions per thing, from newest to oldest, in `~/.specialist-agent/versoes-anteriores.json`. When saving, the entry with the same `version`, the same `commit` and the same pip versions as the new one leaves the list.
R4. How it rolls back: skill and folder with a commit, through `git -C <pasta> reset --keep <commit>`, plus the saved pip, if any. Nothing is deleted: git refuses only if there is a local change in a file that differs between the current commit and the target; the other local changes stay.
R5. Folder with pip only: `uv pip install --torch-backend=auto "pacote==versão" …`. The saved pip versions come only from `uv pip freeze` filtered by the item's packages, with the same name and version pattern that this step accepts, so the list is never empty for a version the agent saved; only a hand-edited `versoes-anteriores.json` could empty it.
R6. npm app: `npm install -g <pacote>@<versão>`.
R7. Plugin and app without npm: the GitHub releases page filtered by the version, as a manual step. Claude Code's `claude plugin install` takes no version, so a plugin cannot be pinned from here; a marketplace with a pinned commit is `planned/install-from-web.md` R1.
R8. With no way to roll back, the thing does not show the button.
R9. Roll back asks for the window key and always goes through the modal, which shows the target version, when it is from, the plan code and whether it is a manual step.
R10. After a roll back with result `ok`, the used version leaves the list. On every read of what is installed (the one at agent start, the one at the end of each job, including one cancelled in the queue, and the button), the newest saved version that became equal to the one in use (same `version`, `commit` and pip) leaves the list and the previous one goes back to the top: the update changed nothing (it failed, it was already on the latest, it was cancelled or it was lost when the agent closed) or the roll back already happened (including one done by the user, such as the plugin one through the page). Left out are the things that were in a job queued, running or waiting at any moment of the read (before it, after it or after each wait of the check), those being saved for an update and those that got a new saved version during the read: the read may be from before the job. With a different version or commit, it does not even read pip; with pip saved and no way to read the current pip, nothing leaves. A pip already read as different from the saved one is not read again while the newest saved version and the last change time of the folder's `.venv` `site-packages` stay the same; with no `.venv`, it is read on every read.
R11. Skip: `ignoreVersion(chave, versão)`, only with the window key (without it, 403 `confirm`). The version follows `^[\w.+-]{1,64}$`. An unknown key or an invalid version gives an error.
R12. Skipped version: the status becomes `atualizado` with the `ignored` mark, as long as the latest version is equal to the skipped one. The mark stays saved until `ignoreVersion(chave, null)`, which warns again.
R13. What's new by commit: only the link `https://github.com/<repo>/compare/<de>...<para|HEAD>`, without calling the network. With a pending update (status `atualizar` to a version different from the one in use: the drawer and the job that has not run yet), the `de` is the commit in use; without it, the newest saved commit. Otherwise (the finished job in the Fila (Activity) screen, with the new version already in use), the `de` is the newest saved commit; without it, the one in use. The `from` of what's new by version follows the same rule with the version.
R14. What's new by version: GitHub API, in this order: `releases/tags/v<versão>`, `releases/tags/<versão>`. With no matching tag, only the links (never the notes of another version). `releases/latest` only applies when the latest version is not known. 8 s each.
R15. The notes lose the HTML tags and are cut at 6000 characters. The window shows them as plain text (`<pre>`). The title is cut at 200 characters and shows even without notes.
R16. The release link only counts if it is from the repository itself; otherwise it uses the releases page.
R17. With no internet, no notes or with `SA_NO_NET`: only the links. With no known repository: nothing.
R18. What's new is only fetched when the user opens the section. In the drawer, it shows only with the `atualizar` status. In the Fila (Activity) screen, only in `update` jobs and only for the first 5 items.
R19. Only the newest saved version is shown and restored; the others stay in the file.
R20. The `?rollback=<key>` link (or `?voltar=`, its 3.2.0 name) (a key of 1 to 200 characters without control characters, `core/cli-rollback.md` R14) opens the roll back modal. With no saved version for the key, nothing opens.
R21. After install, update or roll back, the agent checks again for updates only of the job's things.
R22. If `versoes-anteriores.json` does not save before an update, the saved version holds in memory (the roll back button shows) and the job starts with a warning step: the line in the log cites the file, the error and that Roll back only works until the agent restarts. The update goes on. The next write that works carries everything in memory.
R23. `ignoreVersion` that cannot write gives an error and the mark does not take effect; the window shows `Não consegui fazer isso agora.` (Couldn't do that right now.) and the status stays as it was.
R24. The GitHub API is called without a token (reading the user's credential is out of scope). When GitHub refuses, for example after the limit of 60 requests per hour per IP, only the links show, as in R17.

## Files

- `apps/manager/src/agent/versions.ts:60` — what is saved; `:84` — the pip mark (R10); `:112` — the same version (R3, R10)
- `apps/manager/src/agent/versions.ts:124` — how each thing rolls back
- `apps/manager/src/agent/versions.ts:137` — roll back steps
- `apps/manager/src/agent/versions.ts:162` — skipped version
- `apps/manager/src/agent/versions.ts:181` — write and the stored failure; `:222` — the saved one equal to the one in use leaves (R10); `:354` — job warning step
- `apps/manager/src/agent/versions.ts:315` — what's new
- `apps/manager/src/agent/rpc.ts:155` — the `rollback`, `ignoreVersion`, `changelog` calls
- `apps/manager/src/agent/controller.ts:245` — after the job: removes the used version and checks again; `:107` — on every read, the saved one equal to the one in use leaves (R10); `apps/manager/src/agent/jobs.ts:273` — the job cancelled in the queue also goes through the end
- `apps/manager/src/interface/src/features/versions/Versions.tsx:14` — what's new, actions in the drawer and roll back modal
- `apps/manager/src/interface/src/request-from-url.ts:25` — `?rollback=` link

## Tests

- `apps/manager/tests/agent/versions.test.ts` — what is saved, limit of 5 (only with commit), each way of rolling back, skip, what's new by commit and by version, no internet.
- `apps/manager/tests/agent/status-and-versions.test.ts` — removing the repeat with pip (R3), update that changed nothing, pip that could not be read, manual roll back, the version being saved, the update saved in the middle of the check and the pip that is not read again until `.venv` changes (R10), `de` of what's new before and after updating (R13); with the agent in a fake home: update that ends without changing the commit, cancelled in the queue, finished in the middle of a read, lost on restart, roll back `ok` and roll back done by the user (R10).
- `apps/manager/tests/interface/versions.test.tsx` — roll back modal, skip and undo, what's new only on open.
- `apps/manager/tests/agent/atomic-write.test.ts` — file that does not save: version in memory, warning in the job in Portuguese and English, next write and error on skip (R22, R23); `apps/manager/tests/interface/unsaved-version.test.ts` — the warning in the window (R23).

## Known failures

None.
