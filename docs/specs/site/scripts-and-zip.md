# Scripts and .zip in the browser

> Status: ready · Area: site

## What it does

Generates, in the browser, the scripts that install the setup without the manager.
The user downloads a `.zip` or copies the script. Nothing is sent out.

## Rules

R1. There is a script only for Windows (PowerShell) and Mac (bash). The system comes from `os` in the local state. There is no Linux script: with no `os` saved and a PC on Linux (`pc.os`), the "Prefere scripts?" box, the drawer lines and the skipped-items warning of My setup do not fall back to Windows. The box and the drawer show a note (`set.noLinux`, `set.noLinuxApp`, or `set.noLinuxOnly` when the manager is not published) and no system is pressed in the selector; with the manager published, the note points to its install command, which has a Linux option. Picking Windows or Mac by hand saves `os` and shows that script.
R2. Download and copy require the disclaimer accepted (`disclaimerAccepted`). Without it, the buttons are disabled.
R3. The `.zip` is built with the local JSZip (`/vendor/jszip.min.js`), loaded only on click.
R4. Files in the `.zip`: `.bat` and `.ps1` (Windows), `.command` and `.sh` (Mac) and the README (LEIA-ME). Names in the page language.
R5. The `.ps1` and the README come out with BOM and CRLF. The `.bat` comes out with CRLF, without BOM. The `.sh` and the `.command` come out with LF and mode 755.
R6. The scripts, the `.bat` and the drawer lines come out in ASCII (`ascii()`: no accents, typographic quotes become `'`). The README does not go through `ascii()`.
R7. The README lists the items, the ones skipped because they are already installed and the disclaimer sentences.
R8. Prerequisites (git, uv, node, ffmpeg, espeak, docker, claude) go in the core package order.
R9. An item with no version for the system, or a `one` item with an empty command for it, becomes a warning and goes into the script's skipped list, as in the core plan. The build already refuses an empty `one` line for a system the item supports (`operations/catalog-validation.md` R7).
R10. A repeated `claude plugin marketplace add` runs only once and does not count as an error.
R11. On Windows, `claude mcp add ... -- npx` gets `cmd /c` before `npx`.
R12. On the item with `{TORCH}`, the replacement is `cuda` only on Windows with the `nvidia` brand saved. In the other cases, `cpu`.
R13. Types `open`, `info` and `repo` with only a message count as a manual step.
R14. The item drawer shows the script lines of that item, with the same system selector. Each item starts with no marketplace seen, so its `marketplace add` always shows.
R15. A failure generating the `.zip` shows a toast and downloads nothing.
R16. Screen text that goes between quotes in the script passes through `psQuote` (Windows) or `shq` (Mac): `"` becomes `'`, `$` and backtick are removed. `shq` also removes `\`. This includes `sw.installingX`, `sw.failX` and `sw.doneX`, whose `{x}` is the script variable with the item name (`$nome` on Windows, `$1` on Mac): the text is quoted and the variable kept. The `sw.*` texts themselves have no `"`, `$`, backtick or `\`.
R17. On Windows, an item of type `cmd`: a command with ` -- ` goes whole inside `cmd /c "..."`. With npx, it becomes `cmd /c "claude mcp add ... -- cmd /c npx ..."`.
R18. `pip` and `repo` items with `pipLocal` install with `uv pip install --upgrade --torch-backend=auto`. The saved brand does not go into that command: `--torch-backend=auto` lets uv detect the GPU on the machine at install time, which is more exact than the brand saved in the browser; the saved brand only replaces `{TORCH}` (R12).
R19. The scripts work in `~/SpecialistAgent` and write the log there (`Start-Transcript` on Windows, `tee` on Mac).
R20. Prerequisites on Windows: winget for git, node, ffmpeg and docker; uv through winget (`astral-sh.uv`) when `winget` exists, otherwise `irm https://astral.sh/uv/install.ps1 | iex`, the same rule as the core plan (`core/prerequisites.md` R7); `irm ... | iex` for claude. eSpeak NG is not installed: only its link goes in the list. On Mac: brew, and `curl ... | bash` for claude. Without `brew`, the script installs Homebrew through its remote script.
R21. `skilldir` and `repo` items without an analyzed commit (R27) that already exist are updated to the remote HEAD the way the manager does it (`manager/install-update-toggle-remove.md` R6). On a branch, `git pull --ff-only origin HEAD`. On a detached HEAD, as in a folder the manager took to a released commit, `git fetch origin HEAD` and then `git checkout --detach FETCH_HEAD`; the fetch takes `--depth 1` only when the clone is shallow, so a full clone keeps its history. The script tells the two apart with `git symbolic-ref -q HEAD` and `git rev-parse --is-shallow-repository`, in bash on Mac and with the same commands and `$LASTEXITCODE` on Windows. The logic is written inline on the item's line, since the drawer shows that line alone (R14). As before, a failed update does not count as an error.
R22. Copying without clipboard access opens the preview and selects the text, with the `copy.sel` toast.
R23. Empty list: `set.allInst` shows in place of the buttons. Downloading with the empty list shows `dl.nothing`.
R24. The "Prefere scripts?" ("Prefer scripts?") box comes expanded when the user does not have the app and collapsed when they do.
R25. With `incl` on, the installed items go back to the list and the README has no skipped items.
R26. After the download, the `dl.done` toast names the README file.
R27. A `repo` or `skilldir` item with an analyzed commit (`pinnedCommit`: `security.commit` in 40 hex and the install address equal to `https://github.com/<repo>`, as in `core/install-plan.md` R25) is cloned at that commit: `git clone --depth 1`, then `git fetch --quiet --depth 1 origin <commit>` and `git checkout --quiet --detach <commit>`, each only after the one before worked, and a failure counts as an error. A folder that already exists is left as it is, so the script never takes it to an unanalyzed HEAD; the manager updates it to the released commit (`manager/install-update-toggle-remove.md` R6). This closes `planned/security-phase-2.md` R18. Without an analyzed commit, the item is cloned and updated from the HEAD of its repository (R21). Homebrew, Claude Code and, on Windows without winget, uv are installed with their official remote scripts, without a pinned version.
R28. The lines an item shows on its page and in the drawer (`shownLines`) are what the script runs for it, for a person to read: with no bookkeeping of the script (step, end, lists, failure marks, the checks around the copy of an agent file, `core/agents-in-catalog.md` R10), and what the script would print comes as a `#` comment. The downloaded script stays whole.

## Files

- `apps/web/src/features/installer/common.ts` — `shownLines` (R28)
- `apps/web/src/features/setup/Scripts.tsx:53` — download, copy, 755 (`:61`), expanded box (`:77`) and the Linux note (`:49`)
- `apps/web/src/features/setup/InstallPanel.tsx:99` — `incl`, skipped and `primary`
- `apps/web/src/features/installer/windows.ts` — PowerShell script (uv at `:11`, update of an existing folder at `:27` (R21), `cmd /c` at `:48`, pip at `:55`)
- `apps/web/src/features/installer/mac.ts` — bash script (update of an existing folder at `:22` (R21), Homebrew at `:87`)
- `apps/web/src/features/installer/package.ts:55` — files of the `.zip`, BOM and CRLF
- `apps/web/src/features/installer/common.ts:17-22` — `psQuote`, `shq`, `quoteWithVar`, `torch` and `winMcp` (`:52`)
- `apps/web/src/lib/external-scripts.ts:51` — local JSZip and copy with selection (`:70`)
- `apps/web/src/features/drawer/ScriptItem.tsx:21` — `scriptSystem` (R1), system selector (`:30`) and item lines (`:65`)

## Tests

- `apps/web/test/installer.test.ts` — ASCII, marketplace, `cmd /c`, CUDA, `.bat`, README and `.zip` names, a `one` item with no command for the system skipped (R9), uv through winget or its official installer (R20), the item-name texts quoted with the variable kept (R16), the update of an existing `skilldir` or `repo` folder with both branches, on a branch and detached, with and without `--depth 1`, in both scripts (R21); no bookkeeping in the shown lines of any item (R28). BOM and CRLF only on the `.ps1`; 755 and `.bat` not checked. The CUDA test passes without checking anything if the item with `{TORCH}` disappears (`:64`).
- `apps/web/test/components.test.tsx` — download only after the disclaimer; on a Linux PC the box and the drawer show the note, the first visit picks no system, and Mac picked by hand gives the Mac script (R1)
- `apps/web/test/texts.test.ts` — no `"`, `$`, backtick or `\` in the `sw.*` texts (R16)

## Known failures

None.
