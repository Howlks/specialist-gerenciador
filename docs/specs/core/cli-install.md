# CLI: install

> Status: partial · Area: core

## What it does

`specialist-agent instalar <alvos>` shows the plan with every command, asks for confirmation and runs it step by step in the terminal. It is the only path that installs without the manager.

## Rules

R1. No target: usage message and exit 1.
R2. Unknown target: lists the problems, suggests similar ids, installs nothing, exit 1.
R3. `--atualizar` downloads the catalog first (see `catalog-validate-download.md`).
R4. `--sistema win|mac|linux` only works with `--simular`. Without it, it is a usage error.
R5. When simulating another system, the prerequisites show as missing and the hardware is not detected.
R6. The hardware is detected only when some item depends on a GPU or uses `{TORCH}`.
R7. The plan is always printed before any question.
R8. Advanced use: the warning comes before the question. `--sim` alone is rejected with exit 1; it needs `--sim --avancado`.
R9. `--simular`: prints the plan and exits with 0, without installing.
R10. Without `--sim`, it asks `[s/N]`. Any answer other than yes cancels with exit 0.
R11. Execution: creates the base folder, runs the prerequisite steps, rereads the PATH, runs the steps of each item.
R12. A step with an error stops the item; the next items go on.
R13. An `open` step does not open the browser: it prints the link.
R14. An `exec` step with `unlessExists` is skipped when the folder already exists and, with `cloneOf`, is a clone of that address ("Vou usar ela como está, sem atualizar"). A folder that exists and is not a clone of that address makes the item fail, without touching it (`core/install-plan.md` R24).
R15. A `shell` step runs with `shell: true`; an `exec` step runs without a shell. The output goes straight to the terminal.
R16. Final summary: ready, manual, skipped and with a problem. Exit 1 when some item failed.
R17. Everything runs as a regular user. `sudo` only appears in the Linux system packages.
R18. A plan with no active item (everything skipped on the system): prints `Nada para instalar no <sistema>` and exits with 0, before `--simular` and the question.
R19. `--gpu`, `--vram` and `--ram` override the detected hardware. Without detection (simulation, or no item needs it), they start from an empty computer.
R20. A `shell` step marked `lenient` (marketplace already added) does not stop the item, neither on an error while running nor on a non-zero code.
R21. A step with a `cwd` that does not exist fails without running the command.
R22. After the prerequisites, what is still missing shows in "Ainda não encontrei: …". Each item that needs it shows "Atenção: falta …" and runs anyway.
R23. Before anything, the PATH gets `~/.local/bin`; on Mac, `/opt/homebrew/bin` and `/usr/local/bin`; on Linux, `/home/linuxbrew/.linuxbrew/bin`. On Windows, after the prerequisites, it gets the Machine and User PATH read by PowerShell; without PowerShell, it keeps the current one.
R24. The summary brings "Como usar" for each ready or manual item that has `run`. When the plan installs Claude Code, it brings the first-use tip.
R25. An invalid `SA-` code and a code with an item outside the catalog have their own messages; the second one suggests `--atualizar`.
R26. The advanced-use packs are the ones asked for by name and the ones that apply to the active items of the plan.
R27. The rejection of `--sistema` without `--simular` comes after the `--atualizar` download and the target check: an unknown target gives the R2 error first.
R28. An item with status `manual` counts as manual in the summary even when every step ran.
R29. A folder that cannot be created (no permission, a file in the path) shows `Não consegui criar a pasta …` with the error code. In the `mkdir` step, only that item stops (R12). For the base folder, nothing runs: every active item shows under "Com problema" in the summary, without the folder line, and the exit is 1.
R30. A failed item is not undone. If some `mkdir`, `exec` or `shell` step had already run, the terminal says `Não desfiz o que já tinha rodado antes do erro` and lists those steps; the "Com problema" line of the summary also asks to check `o que ficou no lugar`. These do not count, because they changed nothing: the `mkdir` of a folder that already existed, the `exec` skipped by R14 and the `lenient` `shell` that gave an error (R20).

## Files

- `packages/cli/src/commands/instalar.ts:42` — `cmdInstalar`
- `packages/cli/src/commands/instalar.ts:18` — `readPC`, detected hardware and the flags `--gpu`, `--vram`, `--ram`
- `packages/cli/src/commands/instalar.ts:29` — `reportUnknown`, unknown target messages
- `packages/cli/src/install/execute.ts:122` — `executePlan`
- `packages/cli/src/install/execute.ts:61` — `runStep`; `:45` — `criarPasta`
- `packages/cli/src/install/execute.ts:15` and `:25` — `extendPath` and `refreshPath`
- `packages/cli/src/install/print.ts` — printing of the plan and the warnings

## Tests

- `packages/cli/test/cli.test.ts` — no target, wrong id with a suggestion, simulation, `SA-` code, advanced-use warning, `--sistema`
- `packages/cli/test/avancado.test.ts` — `--sim` is not enough with advanced use
- `packages/cli/test/execucao-do-plano.test.ts` — folder of the `mkdir` step and base folder that cannot be created (R29), steps left in place after the error, without the folder that already existed, the skipped `exec` and the `lenient` `shell` with an error (R30)
- `packages/cli/test/pasta-do-clone.test.ts` — a folder that already exists and is not a clone of the address makes the item fail without changing it; a clone of the same address is used (R14)
- `executePlan` and `runStep` (R11 to R13, R15, R16, R20 to R24, R28): no test.

## Known failures

- A failure in a prerequisite step is ignored: the return of `runStep` is not read (`packages/cli/src/install/execute.ts:135`).
- There is no integrity check of what is downloaded (see `install-plan.md`).
- The item's security seal does not block and does not show as an extra question.
