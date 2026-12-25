# CLI: install

> Status: ready · Area: core

## What it does

`specialist-agent install <alvos>` shows the plan with every command, asks for confirmation and runs it step by step in the terminal. It is the only path that installs without the manager. An item whose seal is `risk` goes through the advanced-use warning and question (R8, `core/catalog-format.md` R18); a fresh clone can go to the analyzed commit (`core/install-plan.md` R25 and R31 here; switched off until `planned/security-phase-2.md` R3) and the catalog's package lines carry exact versions (`operations/catalog-validation.md` R16); blocking an item by its seal and checking the integrity of the downloaded catalog are planned (`planned/security-phase-2.md` R5 and R13).

## Rules

R1. No target: usage message and exit 1.
R2. Unknown target: lists the problems, suggests similar ids, installs nothing, exit 1.
R3. `--update` downloads the catalog first (see `catalog-validate-download.md`).
R4. `--os win|mac|linux` only works with `--dry-run`. Without it, it is a usage error.
R5. When simulating another system, the prerequisites show as missing and the hardware is not detected.
R6. The hardware is detected only when some item depends on a GPU or uses `{TORCH}`.
R7. The plan is always printed before any question. With an item the policy refuses, there is no plan: the refused items come out and it exits with 1, also with `--dry-run` (`team-policy.md` R9).
R8. Advanced use: the warning comes before the question. `--yes` alone is rejected with exit 1; it needs `--yes --advanced`.
R9. `--dry-run`: prints the plan and exits with 0, without installing.
R10. Without `--yes`, it asks `[s/N]` (`[y/N]` in English). Any answer other than yes cancels with exit 0; no answer because there is no terminal and nothing piped in names `--yes` and exits with 1, as in `remove` and `project --write`. With `--sandbox`, the limits show before it (`sandboxed-connector.md` R15).
R11. Execution: creates the base folder, runs the prerequisite steps, rereads the PATH, runs the steps of each item.
R12. A step with an error stops the item; the next items go on.
R13. An `open` step does not open the browser: it prints the link.
R14. An `exec` step with `unlessExists` is skipped when the folder already exists and, with `cloneOf`, is a clone of that address ("Vou usar ela como está, sem atualizar"). A folder that exists and is not a clone of that address makes the item fail, without touching it (`core/install-plan.md` R24).
R15. A `shell` step runs with `shell: true`; an `exec` step runs without a shell. The output goes straight to the terminal. A `claude mcp add` of a name the user already has in Claude Code does not run: the connector stays as it is and the item is done, in the window too.
R16. Final summary: ready, manual, skipped and with a problem. Exit 1 when some item failed.
R17. Everything runs as a regular user. `sudo` only appears in the Linux system packages.
R18. A plan with no active item (everything skipped on the system): prints `Nada para instalar no <sistema>` and exits with 0, before `--dry-run` and the question.
R19. `--gpu`, `--vram` and `--ram` override the detected hardware. Without detection (simulation, or no item needs it), they start from an empty computer.
R20. A `shell` step marked `lenient` (marketplace already added) does not stop the item, neither on an error while running nor on a non-zero code.
R21. A step with a `cwd` that does not exist fails without running the command.
R22. After the prerequisites, what is still missing shows in "Ainda não encontrei: …". Each item that needs it shows "Atenção: falta …" and runs anyway.
R23. Before anything, the PATH gets `~/.local/bin`; on Mac, `/opt/homebrew/bin` and `/usr/local/bin`; on Linux, `/home/linuxbrew/.linuxbrew/bin`. On Windows, after the prerequisites, it gets the Machine and User PATH read by PowerShell; without PowerShell, it keeps the current one.
R24. The summary brings "Como usar" for each ready or manual item that has `run`. When the plan installs Claude Code, it brings the first-use tip.
R25. An invalid `SA-` code and a code with an item outside the catalog have their own messages; the second one suggests `--update`.
R26. The advanced-use packs are the ones asked for by name and the ones that apply to the active items of the plan.
R27. The rejection of `--os` without `--dry-run` comes after the `--update` download and the target check: an unknown target gives the R2 error first.
R28. An item with status `manual` counts as manual in the summary even when every step ran.
R29. A folder that cannot be created (no permission, a file in the path) shows `Não consegui criar a pasta …` with the error code. In the `mkdir` step, only that item stops (R12). For the base folder, nothing runs: every active item shows under "Com problema" in the summary, without the folder line, and the exit is 1.
R30. A failed item is not undone. If some `mkdir`, `exec` or `shell` step had already run, the terminal says `Não desfiz o que já tinha rodado antes do erro` and lists those steps; the "Com problema" line of the summary also asks to check `o que ficou no lugar`. These do not count, because they changed nothing: the `mkdir` of a folder that already existed, the `exec` skipped by R14 or R31 and the `lenient` `shell` that gave an error (R20).
R31. An `exec` step with `afterClone` (the fetch and checkout of the analyzed commit, `core/install-plan.md` R25, R26) runs only when the `unlessExists` step of that folder ran in the same item; when the clone was skipped by R14, it is skipped too and the folder stays at the commit it had. When it fails, the terminal removes the folder that the same item had just cloned and says `Apaguei a pasta <pasta>, que acabei de clonar: ela não chegou ao commit analisado.`; that clone is not listed among the leftovers of R30, and the next run clones again. If the folder cannot be removed, the terminal says so and asks to delete it before running again. The plan shows it with `(só num clone novo)`.
R32. `--ai <id>`, one of the ids of `core/controller-adapters.md` R9 (default `claude`), is the AI the `skill`, `mcp`, `plugin` and `mod` items go into (`core/install-plan.md` R1); `all` is a usage error. With another AI and without `--os`, an AI that is not there exits with 1 before the plan, with what was looked for (`lookedFor`): its folder or, when `~/.gemini` has only Antigravity's files, the two files Gemini CLI writes. The plan opens with `Destino: <IA>` and each item shows its AI; a plan with nothing active says `Nada para instalar no <IA> (<sistema>)`. Rules: `manager/manage-cursor-and-codex.md` R16.
R33. An `mcp` step registers the server with the library's `register` (`manager/manage-cursor-and-codex.md` R13): `Registrei <nome> em <arquivo>` counts as run; a key that already exists, or a server of that name stored in the library, is left as it is and the step is skipped; an error (unreadable file) stops the item.
R34. Windows looks for a program called by its bare name in the current folder before the PATH, and `git fetch` (R31), `uv` and `npm` run inside the folder just cloned: a `git.exe` at the root of that repository would run in place of the real one. `main.ts` sets `NoDefaultCurrentDirectoryInExePath` before any command, for the terminal, the agent and every program they start, so programs come only from the PATH. Mac and Linux never look in the current folder.
R35. The plan shows the weight in the conversation: `~<n> tokens` after each active item that has the catalog's `tok` (`core/catalog-format.md` R21) and, after the list, `Peso na conversa: cerca de <total> tokens a mais em cada conversa, enquanto estes itens estiverem ligados.`, with `(<n> itens não têm estimativa.)` when an active item has none, in the terminal's language (`planWeight`, `core/install-plan.md` R28). With no estimate at all, neither shows.

## Files

- `packages/cli/src/program-search.ts` — `onlyProgramsFromPath` (R34)
- `packages/cli/src/commands/install.ts:72` — `cmdInstall`
- `packages/cli/src/commands/install.ts:28` — `readPC`, detected hardware and the flags `--gpu`, `--vram`, `--ram`
- `packages/cli/src/commands/install.ts:59` — `reportUnknown`, unknown target messages
- `packages/cli/src/install/execute.ts:194` — `executePlan`
- `packages/cli/src/install/execute.ts:100` — `runStep` (with `afterClone`, R31); `:116` — `runOne`; `:48` — `createFolder`
- `packages/cli/src/install/execute.ts:18` and `:28` — `extendPath` and `refreshPath`
- `packages/cli/src/install/print.ts` — printing of the plan and the warnings
- `packages/cli/src/install/execute.ts:79` — `registerServer`, the `mcp` step (R33)

## Tests

- `packages/cli/test/cli.test.ts` — no target, wrong id with a suggestion, simulation, `SA-` code, advanced-use warning, `--os`
- `packages/cli/test/advanced.test.ts` — `--yes` is not enough with advanced use
- `packages/cli/test/plan-execution.test.ts` — folder of the `mkdir` step and base folder that cannot be created (R29), steps left in place after the error, without the folder that already existed, the skipped `exec` and the `lenient` `shell` with an error (R30)
- `packages/cli/test/clone-folder.test.ts` — a folder that already exists and is not a clone of the address makes the item fail without changing it; a clone of the same address is used (R14)
- `packages/cli/test/install-ai.test.ts` — `--ai`: the destination in the plan, `all` and a missing AI, `--os`, the connector written in Cursor and Codex and left as it is the second time (R32, R33)
- `packages/cli/test/pinned-clone.test.ts` — with real git on a local repository (`file://`): the fresh clone ends detached at the analyzed commit, not at HEAD; a folder that already had the clone stays where it was, without fetch or checkout; a commit the server does not have fails the item, removes the fresh clone, leaves it out of the leftovers and a retry clones again (R31)
- `packages/cli/test/program-search.test.ts` — on Windows, a `git.exe` planted in the current folder does not run, directly or through `cmd.exe` (R34)
- `packages/cli/test/plan-weight.test.ts` — each estimate, the total, the items without one, no line without any (R35)
- `executePlan` and `runStep` (R11 to R13, R15, R16, R20 to R24, R28): no test.

## Known failures

None.
