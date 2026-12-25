# No real AI in the tests

> Status: ready · Area: operations

## What it does

The app starts the programs of the AIs, such as `claude`. Its tests run on computers where people use them, and a real `claude` started by a test reads and writes configuration, updates itself and can use the person's account. So the tests of `packages/core`, `packages/cli` and `apps/manager` find a stand-in in the place of each one.

## Rules

R1. Before the tests of the three modules start, a folder with a stand-in for each program (`claude`, `codex`, `cursor`, `cursor-agent`, `gemini`, `opencode`, `agy`, `antigravity`, `copilot`, `devin`, `windsurf` and `code`) comes first in the PATH they inherit. It is first, and not only a PATH without the real ones, because the app also looks in the usual folders of the system. The folder is removed when the run ends.
R2. A stand-in does nothing and ends with 1. With `SA_TEST_AI_CALLS=<file>` it writes one line there for each call: its name and arguments, the current folder and `CLAUDE_CONFIG_DIR`.
R3. On Windows, a folder of the PATH that has one of these programs as `.exe` leaves it: a bare name only starts an `.exe`, so a `.cmd` before it would not hide it. On Mac and Linux, `SHELL` is a shell that keeps the PATH, because the app puts the PATH of the login shell first.
R4. A test that builds its own PATH puts `standIns()` in it, before any folder of the system, and `nodeFolder()` when it needs `node`: npm keeps the real `claude` in the same folder as the real node. A test that needs an answer from an AI puts its own fake before both.
R5. A test at the root refuses, in those three modules, node's folder, a PATH without `standIns()` and an app runner with an empty environment and no `path`, and a `vitest.config.ts` without R1.

## Files

- `packages/core/test/ai-stand-ins.ts` — the programs, `installPrograms` (R1 to R3), `standIns` and `nodeFolder` (R4)
- `packages/core/test/no-real-ai.ts` — the `globalSetup` of the three `vitest.config.ts` (R1)

## Tests

- `packages/core/test/no-real-ai.test.ts` — each program started by its name is the stand-in and writes the call down; the folder of node; the folder with a real `.exe` (R1 to R4)
- `apps/manager/tests/agent/no-real-ai.test.ts` — what the app's own search finds, before and after it reads the PATH again (R1, R3)
- `tests/test-no-real-ai.mjs` — every test file of the three modules, and each pattern refused and accepted (R5)

## Known failures

- R5 reads text with patterns: a PATH put together in another way, or a real program called by its full path, is not seen.
- `scripts/check-journeys.mjs` and `scripts/check-real-apps.mjs` start the real programs on purpose. `npm test` runs neither of them.
