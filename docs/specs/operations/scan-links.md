# Links, submodules and Git LFS in the daily scan

> Status: ready · Area: operations, core

## What it does

Git keeps a short text in place of a symbolic link, a submodule or a Git LFS file, while a clone installs the real one. The daily scan (`operations/catalog-security.md`) read that short text: a `SKILL.md` that was a link had no finding and nothing counted as left out. Now a link is read as the text it leads to, what cannot be read is declared, and an item with an instruction that was not read never gets the clean seal.

## Rules

R1. Every link is followed as the disk of a clone does: link to link, linked folder, `..` after a link, a name in another case (Windows and macOS open it). What it leads to is read with the rules of the link's own path: `SKILL.md` linked to `notes.txt` is an instruction, `run.sh` linked to `run.txt` is a script. A text already read the same way at its own path is not read twice. The findings, `files` and `filesSha256` use the link's path with the blob it leads to; the token estimate counts the text at both paths. A link to a path that does not exist brings nothing: there is no text.
R2. Not read, and counted in `reading` (`operations/catalog-security.md` R26): `links`, the links that leave the repository (absolute or by `..`), enter a submodule, go in circles or pass a limit (2,000 links, 40 hops for one path, 20,000 files behind links); `submodules`, each one; `lfs`, each file to read that is a Git LFS pointer (up to 1,024 bytes, as Git LFS decides). A picture or other file the scan never reads is not counted. A counter above zero makes the coverage `partial`; the counter alone does not change the level.
R3. `instrucao-nao-lida` (caution, one per path in `file`) says that something the AI takes orders from was not read, so the level is never `ok`. It is given for an instruction file, an agent file the catalog installs, a hook, plugin or connector configuration, a `package.json` or a file its install scripts run, when it is a link of R2, a pointer, over 300 KB, past the 1,500 cut or could not be opened; and for a link of R2 or a submodule where instructions live (`skills/`, `agents/`, `commands/`, `.claude/`) or that a `plugin.json` or the root `marketplace.json` names. Other code left out is only counted. It goes after the other findings of the same level and takes only the places they leave in the list of 12, one at least.
R4. The change summary (`operations/catalog-security.md` R27) follows the links of both commits: a new text behind a link, a link that leads elsewhere and a link that becomes a file count at the link's path, with their lines, permissions and hook events.
R5. `RULES_VERSION` went from 5 to 6, so the next run reads every repository again: a reading made before cannot tell whether a link hid something.

## Files

- `scripts/security-links.mjs` — `parseTree`, `submodulesOf`, `followLinks` (R1), `isLfsPointer` (R2), `namedPaths` (R3)
- `scripts/security-rules.mjs` — `linkedToRead` (R1), `unreadFindings` (R3), `RULES_VERSION` (R5)
- `scripts/security.mjs` — `scanRepo` (R1 to R3), `summarizeChanges` (R4)
- `packages/core/src/security-reading.ts` — the lines of the three counters in both languages (R2)

## Tests

- `tests/test-scan-links.mjs` — R1 to R4 on local repositories written into the index, so no link is made on the disk
- `packages/core/test/security-reading.test.ts` — the texts (R2)

## Known failures

- The content of a submodule or of a Git LFS file is never downloaded, only declared unread. A script that a skill runs and that is a pointer brings the counter, not the finding.
- A released commit that is no longer the newest one is not read again with the new rules (`operations/catalog-security.md`, Known failures). On 2026-12-25 no catalog item had an unread link, submodule or pointer among the instructions it installs, at the analysed, the released or the newest commit.
- The analysis of an item from outside the catalog (`core/analyze-outside-item.md`) does not follow links: it counts them as left out.
- A repository over the 1,500 cut gets the caution for an instruction past it, even in a folder the item does not install. On 2026-12-25 this changed one item, `ecc`, from no caution to caution.
- The scan does not open npm packages, so it has no tarball to read; npm itself leaves links out of a package.
