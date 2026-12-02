# Prerequisites

> Status: ready · Area: core

## What it does

Finds which programs are missing on the computer for the chosen items (Git, uv, Node.js, FFmpeg, eSpeak NG, Docker, Claude Code) and builds the steps to install each one, per system. What the terminal does after the steps and the simulation of another system are in `cli-install.md` (its rules R5 and R22); the MCP tool, in `mcp-connector.md`.

## Rules

R1. The order is fixed: `git`, `uv`, `node`, `ffmpeg`, `espeak`, `docker`, `claude`. Ids outside the list go to the end.
R2. Only the `need` of items that have a version for the system counts. In the plan, a `one` item without a command for the system (skipped item) is also left out.
R3. `hasPrereq` returns `true`, `false` or `null` (cannot check).
R4. Check: `where` on Windows; `command -v` on Mac and Linux.
R5. Exceptions: eSpeak on Windows is the folder `%ProgramFiles%\eSpeak NG`; Git on Mac is `git --version` with exit 0.
R6. Windows: `git`, `node`, `ffmpeg` and `docker` through `winget install -e --id <pacote>`. Without `winget`, each one becomes a manual step with the `noWinget` text.
R7. Windows: `uv` through `winget install -e --id astral-sh.uv` when `winget` exists, otherwise through `irm https://astral.sh/uv/install.ps1 | iex`; `claude` through `irm https://claude.ai/install.ps1 | iex`; `espeak` opens the releases page and stays manual.
R8. Mac: installs Homebrew if it is missing and some step needs it. Then `brew install`. Docker through `brew install --cask`. `claude` through `curl ... | bash`.
R9. Linux: `brew` if it exists; otherwise `apt-get`, `dnf`, `pacman` or `zypper`, with `sudo` when not root.
R10. Linux without root and without `sudo`, or without a known package manager: manual step, with the labels of all the ids of the single command (R17).
R11. Linux: `uv` and `claude` through the official installers (`curl | sh`). Docker opens the guide and stays manual, with the `dockerLinux` text.
R12. The note "Abra o Docker Desktop uma vez" ("Open Docker Desktop once") only comes out on Windows with `winget` and on Mac, after the Docker step.
R13. The step texts can be replaced with another language (`env.tx`).
R14. In the plan, only a prerequisite with `found: false` generates a step. With `null`, it generates neither a step nor a warning; the terminal plan shows `?` next to it.
R15. The step labels come from the catalog's `prerequisitos` field; without it, from `PRE_LABELS`; without both, from the id.
R16. If `claude` is missing, the plan comes out with `installsClaude` on.
R17. Linux: `git`, `node` (`nodejs npm`), `ffmpeg` and `espeak` go in a single command, with the labels of all of them together.
R18. An id without a known installer becomes the manual step "Instale o <rótulo> antes de usar", on any system.
R19. The terminal's `pc` command lists every id of R1 with ✓ or ✗.
R20. A package manager is used when one exists (`winget` on Windows, `brew` on Mac, the distribution's on Linux). Claude Code, Homebrew and `uv` without `winget` (or on Linux) use the vendor's official HTTPS installer, as their documentation says, without a hash: the vendors change these scripts with each release, so a pinned hash would break the step.

## Files

- `packages/core/src/prereqs.ts:12` — `neededPrereqs`
- `packages/core/src/prereqs.ts:47` — `prereqSteps`
- `packages/core/src/node/prereqs.ts:21` — `hasPrereq`
- `packages/core/src/plan.ts:260` — labels, `missing` and `installsClaude` in the plan
- `packages/cli/src/install/print.ts:56` — marks ✓, ✗ or ? in the terminal plan
- `packages/cli/src/commands/pc.ts:26` — "Ferramentas" line of the `pc` command

## Tests

- `packages/core/test/core.test.ts:192` — order, Windows with and without winget (also `uv`), `installsClaude`, Mac with and without Homebrew, Linux with apt and `sudo`, Linux as root without `sudo`, R2
- `packages/core/test/prerequisites.test.ts` — Linux without `sudo` and without a known package manager: manual step with the label of all of them (R10)
- `packages/core/test/install-plan.test.ts` — an item skipped for lack of a command does not pull a prerequisite (R2)
- `packages/cli/test/cli.test.ts:100` — simulation of Linux, Mac and Windows
- No test: R12 (Docker note), R14, R18, R19.

## Known failures

- In the terminal, a failure in a prerequisite step does not stop the install (see `cli-install.md`).
- The `pc` command shows `null` (cannot check) as ✗, the same as missing (`packages/cli/src/commands/pc.ts:26`).
- The item sheet shown for another system assumes `brew` is present (`packages/cli/src/commands/catalog.ts:131`). The spec for this behavior is missing.
