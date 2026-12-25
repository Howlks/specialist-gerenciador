# Real programs check

> Status: ready · Area: operations

## What it does

Installs the programs of the AIs and asks each one, with its own list command, what Specialist Agent put in it and took out of it. The unit tests check the files the manager writes; only the program can say that it reads them. It runs by hand, before each launch.

## Rules

R1. The programs: Gemini CLI (`gemini`), OpenCode (`opencode`), GitHub Copilot CLI (`copilot`, for VS Code), Devin (`devin`, for Windsurf) and Antigravity (`agy`). Cursor and Codex are not in it.
R2. For each program: read its lists, `install emil supabase-mcp playwright-mcp --ai <ai> --yes`, read them again, `remove` the three and read them once more. A part (connector with an address, connector with a command, skill) is `proven` when the program lists it only after the install, and `disproven` otherwise. What a program shows only after a login is `not proven`, never a workaround: today, the skills of Antigravity.
R3. Everything runs in a temporary home folder, without the person's keys, tokens and configuration folders. Devin on Windows reads the account's folder whatever `USERPROFILE` says: it runs only in CI, where the machine is thrown away, and is `not proven` elsewhere.
R4. `--install` installs the programs in their newest versions, with npm and the installers of Antigravity and Devin, and is refused outside CI. On Linux it also checks OpenCode 1.4.17, 1.17.20 and 1.18.0, which do not start with a connector in `mcp.servers` (`core/controller-adapters.md`). `--only=<ai>` checks one program.
R5. The exit code is 1 when a part is disproven or, with `--install`, when a program does not start. The table goes to the log and to the run's summary.
R6. The workflow "Real programs" has only `workflow_dispatch`: no schedule, `contents: read`, no secret, on Ubuntu and Windows. It is not a gate: the programs change without notice, so a failure asks for a look, not for a blocked pull request.
R7. The rule and the tool filter come after R2, with `rules install`, `context --measure` and a profile whose `tools` keeps two tools of the connector (`core/per-tool-profile.md`). Devin lists its rules by itself. OpenCode and Copilot CLI are asked "hi" four times, with their own setting for a local model: a small server of the script, on `127.0.0.1`, that answers "ok" and keeps the tools and the text of each request. The rule is `proven` when it is in the request only while installed; the filter, when the tool that leaves is in it before and after the profile and not during it, and the one that stays is. A change of profile asks a person first (`core/profile-requests.md`): the script runs the same command with "yes" as the answer. When no request arrives, both are `not proven`. Gemini CLI and Antigravity show neither without a login; Devin has no filter.

## Files

- `scripts/check-real-apps.mjs` — the check
- `.github/workflows/real-apps.yml` — the workflow

## Tests

- `tests/test-real-apps.mjs` — the verdicts (R2, R7), the list of programs (R1), the environment (R3), the refusal outside CI (R4), and the profile that the script applies and takes back (R7)
- `tests/test-workflows.mjs` — the rules of every workflow

## Known failures

- macOS is not in the matrix.
- `workflow_dispatch` only shows in the Actions tab after the file is on the default branch.
