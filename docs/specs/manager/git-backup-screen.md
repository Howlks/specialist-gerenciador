# Git backup in Settings

> Status: ready · Area: manager

## What it does

"Cópia num repositório Git seu" ("Backup in your own Git repository"), in Settings, sends the library and the profiles to a private Git repository of the user's, brings them to another computer and lists the last sends. The rules of what goes and what comes in are the core's (`core/git-backup.md`), the same the terminal's `backup` uses.

## Rules

R1. It is separate from the Drive backup (`drive-backup-and-export.md`) and needs no account in the app: it uses the git and the sign-in already on the computer.
R2. `gitBackup()` gives the address kept, with `~` for the home folder, and the last 10 sends. It only reads, makes no network request and needs no window key. Without git the address still shows.
R3. With no repository kept, the section has a field for the address, and the buttons wait for one. With one kept, the field goes away, the calls name none, and the section says how to use another.
R4. A plan runs git and reaches the network, so `gitPush` and `gitPull` always need the window key, also only for the plan. An address, a mark or a date of another shape is a 400.
R5. "Enviar cópia" shows what goes in, goes out and changes, what does not go and why, what stays in the repository and why, the fields that go empty and the files with their sizes. "Enviar agora" sends the plan's time and mark (a hash of all of it); the agent plans again and sends only if the mark is the same. Otherwise nothing is sent and the new plan shows, saying that something changed. With nothing to send, the view says the copy is up to date.
R6. Before git runs, the agent refuses with `busy` (one send or pull at a time), `jobs` (an install or removal is running), `policy` (the team policy is invalid) and, for a send, `private` (what is private is not known).
R7. "Trazer cópia" shows each item with what happens to it, what the policy refuses and what curation blocked with the reason, the risk warning of a plan, and what each connector that comes in runs with the fields to fill in. An item with another version here stays out by name (`core/git-backup.md` R28), also when nothing else comes in, with a button "Trazer também a outra versão" (Bring the other version too): it makes another plan, with those coming in, and brings nothing by itself. "Trazer agora" sends the mark, under the same check as R5. git and the import both run in the separate thread (`tools-worker`), so a large copy does not freeze the window. Meanwhile an install or removal that is asked for waits in the queue, so no job starts in the middle.
R8. Every error has a text in both languages. git's message, already without secrets, shows below it. Everything that comes from the repository or from git shows as plain text. Closing the view does not stop a send already confirmed.
R9. The demo has a sample repository and changes only its memory.

## Files

- `apps/manager/src/agent/git-backup.ts` — `createGitBackup`: the checks, one at a time, and the writing of a pull (R4 to R7)
- `apps/manager/src/agent/git-tasks.ts` — `gitInfo`, `gitPush` and `gitPull`, run in the thread of `apps/manager/src/agent/tools.ts`; the views and their marks (R2, R5, R7)
- `apps/manager/src/interface/src/features/settings/GitBackup.tsx` — the section and the view; `apps/manager/src/interface/src/state/git-actions.ts` — the plan and the confirmation
- `apps/manager/src/interface/src/api/demo/git.ts` — the demo (R9)

## Tests

- `apps/manager/tests/agent/git-backup.test.ts` — with fake homes and a real bare repository: the key and the arguments; a plan that changed is not sent; the send and its history; a pull on another computer; a policy, a blocked item, a private item; `busy`, `jobs`, `private` and `policy` before git runs; git's error (R2 to R8)
- `apps/manager/tests/interface/git-backup.test.tsx` — on the demo: the field and the buttons, what each confirmation sends, the plan that changed, the pull's warnings as plain text, an error, a text for every code (R3 to R8)

## Known failures

- When git needs a new sign-in, the window of the computer's own credential manager may open; the terminal never asks (`GIT_TERMINAL_PROMPT=0`), so without a manager git refuses and its message shows.
- Changing the repository is done by deleting `~/.specialist-agent/git-backup.json`.
- Outside this spec: the older sends, which `specialist-agent backup history --all` lists.
