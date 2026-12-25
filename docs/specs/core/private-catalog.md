# Private catalog next to the public one

> Status: ready · Area: core

## What it does

The user or the team points Specialist Agent at their own Git repository, with items and packs in the catalog's format. The terminal and the manager show them next to the public ones, marked as private, and a pack can mix the two. Everything is free. Access is the user's own Git access: the project reads and keeps no credential. User guide: `docs/TEAMS.md`.

## Rules

**The repository (terminal)**
R1. `private add <url>` takes only `https://host/path`, with no user, password, `?`, `#`, space or backslash (`privateUrlProblem`). Anything else exits with 1 before running Git; with a user or password, the message points to `gh auth login` and `gh auth setup-git`.
R2. `add` shows the address and warns that installing an item runs that repository's commands and that nobody checks them. Then it asks; yes is not the default. `--yes` skips the question. With no terminal and no `--yes` it exits with 1. Any other answer saves nothing and exits with 0.
R3. `fetchPrivateCatalog` clones with the user's Git into a temporary folder: depth 1, no checkout, no tags, no submodules, no template, no hooks, never a prompt, only `https` (or `ssh`, for whoever's own Git rewrites https to it). It reads only `catalog.json` at the root, straight from Git's objects, and deletes the folder. No other file of the repository reaches the disk as a file.
R4. `catalog.json` must be a regular file (a link or a folder is refused), up to 5 MB, in UTF-8 and valid JSON.
R5. Only a catalog that joins with no problem (R9 to R13) is saved, in `~/.specialist-agent/private-catalog/`: `catalog.json` and `config.json` (`{ version, url, commit, connector }`), mode 600. On a problem, up to 5 are shown, nothing is saved and it exits with 1.
R6. One private catalog at a time: a second `add` exits with 1 and points to `remove`.
R7. `update` downloads and checks again. No Git or no access: the copy stays and it exits with 0. A catalog with problems: the previous copy stays and it exits with 1.
R8. `remove` asks (as R2) and deletes that folder. What was installed stays. `private` alone shows the address, the commit and the numbers or the problems. Only `git` uses the network.

**Joining (`mergePrivateCatalog`), with the file as untrusted input**
R9. Any problem leaves the whole private catalog out and the public one untouched. The catalog commands then warn with up to 5 problems. It is checked again on every read, against the current public catalog.
R10. Only known fields go through. `security`, `official`, `house`, `gh`, `claim`, `detect` and any other are dropped, so an item never carries our seal; `private: true` is written by the merge, never read from the file. `kinds`, `environments`, `prerequisites`, `categories`, `themes` and `site` come only from the public catalog. `advanced`, `risk` and `network` count.
R11. A private item or pack never takes the place of a public one. It is refused when its id equals a public item or pack id, separators and case aside; when its name (or English name) equals a public one; when its `repo` or install address is a public item's repository; when its install folder is a public item's folder; or when the id starts like a code. A regular private pack never switches off the advanced-use warning of a public item (`advancedPacksOf`).
R12. Every text is checked: 600 characters on one line, 4,000 in prose; no control, invisible, zero-width or text-direction character, so a command cannot look different from what runs; lists up to 200, nesting up to 6, 500 items and 200 packs. An install folder is a plain name (no `..`, no leading `-`, no Windows device). A clone address follows R1 and a page is https. Untrusted text inside a message is cut and cleaned.
R13. The joined catalog also passes `validateCatalog`: `deps`, `req.from` and `mods` may name a public id. The public catalog never points to the private one, and `~/.specialist-agent/catalog.json` never receives it.

**Where it shows, and what never leaves the computer**
R14. `catalog`, `combos`, `install` and `project` see the private items, marked "privado". They have no stars, no seal and no "novo" mark (`isNew` is false). The plan carries the `private` notice: "Itens privados, sem verificação do Specialist Agent: (names)".
R15. The MCP connector does not show them, because what it answers goes to the AI's company. `private add --connector` turns it on, after its own warning: then the cards and packs carry `private: true` and `security` is `null`. `recommend` marks them with `private: true` too. Without it, `search_catalog`, `get_item`, `install_plan` and `recommend` answer as if the item did not exist, and the connector's controller does not know the private catalog. An item already installed is a local skill or connector like any other: `find_skills` finds it by its own name. A new choice applies when the connector starts again.
R16. Nothing made to be shared carries a private id: the `SA-` code of `combos` leaves them out and says how many, `profile export` and `report` use only the public catalog, `project --write` leaves out a private item that was not already in the file, and `backup push` leaves out private items and what names them (`git-backup.md` R20). A `specialist-agent://` link never reaches them. `open`, `open_in_app` and the window step of `project` do not send them to the manager: the person installs them in "Descobrir", in the window, or from the terminal. In the manager, the account, the version code, the report, the links and the Drive backup use only the public one (R17).

**Manager**
R17. The agent joins the private catalog with `loadPrivateCatalog` at the start, after each new public one and whenever its files changed on the disk (looked at on each read of what is installed), without running `git`. The window marks items and packs "Privado" ("Private"), says in the drawer that nobody checked them, and shows no security tab, no "novo" and no form that sends a tip. A catalog with a problem stays out whole, and "Descobrir" shows up to 5 of its problems.
R18. What the agent sends or receives knows only the public one: an install request from a link, the site or the connector never reaches a private item, a decoded code drops it, the `SA-` code of an update leaves it out, the security report does not know it, and nothing is asked on the internet about its repository. The account's snapshot of this computer leaves out what is linked to a private item, by its item or its name; while the catalog has a problem, the last snapshot stays. The Drive backup: `manager/drive-backup-and-export.md` R9a.

## Files

- `packages/core/src/private-catalog.ts:29` — `isPrivate`; `:40` — `hasHiddenChars`; `:58` — `privateUrlProblem`; `:197` — `mergePrivateCatalog` (R1, R9 to R13)
- `packages/core/src/node/private-catalog.ts:63` — `loadPrivateCatalog`; `:121` — `fetchPrivateCatalog`; `:179` — `savePrivateCatalog`; `:193` — `removePrivateCatalog` (R3 to R8); `privateUnread`, shared by both backups
- `packages/cli/src/commands/private.ts:62` — `privateCatalog`, the command (R1 to R8)
- `packages/cli/src/context.ts:68` — `loadCliCatalog`: `catalog`, `publicCatalog` and `privateCatalog` (R9, R14 to R16)
- `packages/cli/src/policy.ts:46` — `stopBeforeManager` (R16); `packages/cli/src/mcp/server.ts:62` — `runMcp` (R15)
- `apps/manager/src/agent/controller.ts` — `joinPrivate`, `refreshPrivate`, `accountEntries`; `apps/manager/src/interface/src/features/team/PrivateProblem.tsx:6` — `PrivateProblem`; `apps/manager/src/interface/src/components/Badges.tsx` — `PrivateTag` (R17, R18)

## Tests

- `packages/core/test/private-catalog.test.ts` — R1, R9 to R14: what joins, what is dropped, impersonation and hostile content
- `packages/cli/test/private.test.ts` — R1 to R8 with a real local repository and a fake home; R14 to R16
- `apps/manager/tests/agent/private-catalog.test.ts` — R17 and R18 with the real controller; `apps/manager/tests/interface/private-items.test.tsx` — the marks, the drawer and the notice, in both languages

## Known failures

- Decided on 2026-12-24, the conservative option in each: the items stay out of the connector unless asked for (R15); the repository is not kept, only its checked `catalog.json` (R3); an item of a public repository is refused, even for another skill of it (R11), so the pack uses the public id.
- What an item's command does cannot be checked: a private item runs what its repository says, after the plan shows it and the person confirms.
- Adding, updating and removing the private catalog is only in the terminal.
- What the account sent before the catalog was added stays in Drive until the next sync replaces it.
- Outside this spec: more than one private catalog, automatic update, and the security read of the private items (`planned/analyze-outside-item.md`).
