# Real journeys

> Status: ready · Area: operations

## What it does

Packs the command line, installs the packed file with npm in a clean home folder and does what a person does, from installing a skill to uninstalling the agent. The unit tests use fake homes, fake downloads and fake questions; here only the AI account is missing, because nobody signs in.

## Rules

R1. `node scripts/check-journeys.mjs` runs only with `CI=true` and exits with 1 anywhere else: it installs programs, starts the agent and writes shortcuts and registry keys. `--only=<journey>[,<journey>]` runs a part.
R2. The CLI comes from `npm pack` and is installed with `npm install --global` under a folder with a space and accents, next to the real `claude` and `codex`. Each journey has a home of its own, with settings, a skill and a connector the person already had, and an environment with no key, token or configuration folder of anyone. The command is called by its name in the PATH. Codex on Windows finds its folder by the account and not by `USERPROFILE`: only `codex mcp list` gets `CODEX_HOME`.
R3. The journeys:

| Journey | What it does |
|---|---|
| `agent` | `open`, the address on `127.0.0.1` and not on the network, `status`, `scripts/check-agent.mjs`, `stop`, `start`, `uninstall --all-data`, and nothing left in the home folder |
| `install-claude` | a skill, a connector, agents and a pack with plugins; the list; again; in the window's API, with the key a window gets: the update of a clone that is one commit behind, the rollback and the removal of everything |
| `install-cursor`, `install-codex` | a skill, connectors of both kinds and a pack; the list; again; `remove` of everything |
| `terminal` | everything in the terminal, next to a plugin and a marketplace the person has: `list`, `update` and `rollback` of a clone that is one commit behind, `remove` of a skill, agents, a connector and a plugin and `--undo`, the window seeing it while the agent runs, and at the end only what the person had |
| `real-updates` | a plugin of a real marketplace and two real npm programs, one with the catalog's exact version and one without, each a version behind: `update`, `rollback` (npm installs the version before; the plugin prints its page and nothing changes); then the window removes a skill, a connector, an npm program and the plugin, now a version behind, and `remove --undo` says both versions of the plugin and brings each one back |
| `rules` | the real download of a catalog rule, in the user's files and in a project; `remove` and `remove --undo`; `unify` |
| `profile` | the question answered no and yes in a real pseudo-terminal (`node-pty`, installed by the script at a fixed version), and the restore, after which only the router and its connector stay |
| `backup` | a bare Git repository on disk and two homes: push, change, the refusal of a computer that is behind, pull, history |
| `private-catalog` | a Git server with https on `127.0.0.1` (`git http-backend`, a certificate made in the run): add, install, update, a broken catalog, remove; the backup leaves the private item out |
| `policy` | the project's file refuses, the machine's requires, a broken file refuses everything |
| `window` | the window in the Chrome of the machine, with no screen (`playwright-core`, installed by the script at a fixed version): two rules in a plan, one of them removed there and brought back by `remove --undo`, a profile request in two windows, and the limits of a connector (R8) |
| `reading` | `analyze` of a public repository, `overlap`, `report`, `context` and `context --measure` with a real connector |

R4. Where something leaves, the files of the AI have to be what they were before, compared by content. Left out of the comparison: the `.sa-bak` copy the manager keeps, the skills Codex writes for itself, and the format `claude plugin` gives `settings.json`, whose content is compared. No marketplace of ours stays.
R5. The exit code is 1 when a check fails or a journey checks nothing. A journey that breaks does not stop the next one. The table goes to the log and to the run's summary.
R6. The workflow "Real journeys" runs on Ubuntu and Windows every Wednesday (with `SA_AUTOMACAO`), and by hand on macOS too, whose machines are few, with `contents: read` and no secret. It is not a gate: a failure may come from a site or a program it uses, so it asks for a look.
R7. A defect a journey finds is fixed with a test of its own in the package, so the next one is caught before.

R8. In `window`, npm gets `specialist-agent` from the packed file, by a registry on `127.0.0.1` that sends every other package to the real one, so the launcher that runs is the one under test. On Linux the limits are typed in the window; then the command Claude Code would run, read from `.claude.json`, starts the connector, which has to answer with its tools. The system's own view of its process gives its network, variables and files, and a probe in its place, with the same limits, tries the home folder, another address and a variable. The same probe without limits does all of it. On Windows the plan says why there are no limits and the launcher refuses.

## Files

- `scripts/check-journeys.mjs` — the journeys; `scripts/journey-window.mjs` — `window` (R8)
- `.github/workflows/journeys.yml` — the workflow

## Tests

- `tests/test-journeys.mjs` — the refusal outside CI (R1), the environment and the quotes (R2), the list (R3), the comparison (R4) and the result (R5)
- `tests/test-workflows.mjs` — the rules of every workflow

## Known failures

- Nobody signs in: what an AI answers with the installed skill or connector is not checked, and Cursor, which has no program here, is checked by its files.
- macOS only runs by hand.
- The connector the measure starts is downloaded from npm; the other connectors are registered, not started.
- `workflow_dispatch` only shows in the Actions tab after the file is on the default branch.
