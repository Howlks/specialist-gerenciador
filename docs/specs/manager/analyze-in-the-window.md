# Analyze in the window

> Status: ready · Area: manager

## What it does

Something installed that is not in the catalog has no seal, because curation never saw it. In its drawer, "Analisar neste computador" ("Analyze on this computer") runs the catalog's checks on it here. "Analisar um endereço" ("Analyze an address"), in Installed, does the same with a public GitHub repository, before anything is installed. The reading, the rules and the result are the core's (`core/analyze-outside-item.md`), the same as the terminal's `analyze`.

## Rules

R1. The agent call `analyze(target, network)` needs the window key (`window-confirmation.md` R1): without it, 403 `confirm`, no pending request and no reading.
R2. The target is `{ key }`, an entry of the last scan, or `{ url }`. Anything else, a path included, is a 400. The answer is the result or `{ ok: false, error }`: `no-files` (nothing to read), `address` (the address is not in the format of `core/analyze-outside-item.md` R1), `needs-network` (an address without `network`), `offline` (an address with `SA_NO_NET`), `unreadable` (the clone failed), `busy` (one analysis at a time) or `stopped` (R10). With `SA_NO_NET` nothing is asked of the network, whatever was confirmed.
R3. The drawer has the "Segurança" ("Security") tab, with the button, for an entry without a catalog item from source `plugin`, `skill`, `agent`, `mcp` or `folder` (`canAnalyze`); a program or a manual item has none. A `skill` folder is read as a skill, an `agent` as one agent file, a connector by its command line only (`core/analyze-outside-item.md` R5).
R4. The button opens a question before anything is read: what leaves the computer (`core/analyze-outside-item.md` R7), with "Analisar" ("Analyze"), "Analisar sem rede" ("Analyze without network") and "Cancelar" ("Cancel"). An address has no "sem rede".
R5. The result shows in the same place, as plain text and never HTML: the label and the level with their name, the day and the commit, that curation did not review it, the findings with the text of the catalog's (`sega.*`), the `file:line` and the snippet, what was read and what stayed out, the packages not checked, the layers, the 8 checks and "Lido por padrões neste computador; não é veredito." ("Read by patterns on this computer; not a verdict."). For an address, it also says what `install` would answer here: the team policy and what curation blocked (`core/team-policy.md` R17).
R6. "Analisar um endereço", next to the search of the Installed table and on the empty screen, opens a drawer with the field. An address in another format is refused in the field, with nothing asked and nothing sent. The question and the result are those of R4 and R5.
R7. Nothing is kept: the agent writes no file and no log line, and the window keeps the result in the memory of the tab until it reloads. If the entry's version or commit changed since, the result says so and asks for a new analysis.
R8. The demo shows sample results and reads nothing.
R9. The texts (`ana.*`) exist in Portuguese and English and never say "seguro", "safe" or "secure" (`planned/security-phase-2.md` R15). While it runs, and when it ends, a status line tells the screen reader.
R10. While it runs, the button that started it says "Parar a análise" ("Stop the analysis"), and the keyboard stays on it. `stopAnalysis` needs the window key. The thread gets the request, ends git and the queries, deletes the temporary folder and only then answers `stopped`; one that does not end in 20 s is terminated. A result that was ready by then is not shown. The answer `busy` offers to stop the one that runs, which may be from another window.

## Files

- `apps/manager/src/agent/analysis.ts` — `createAnalysis` (R2, R3, R7), `analysisTask` (what runs in the thread of `tools.ts`)
- `apps/manager/src/agent/rpc.ts` — the `analyze` call and the shape of its target (R1, R2)
- `apps/manager/src/shared/types.ts` — `canAnalyze`, `AnalysisView`, `AnalysisResult`
- `apps/manager/src/interface/src/features/analysis/Analysis.tsx` — the tab, the drawer with the address, the question and the result (R3 to R7)
- `apps/manager/src/interface/src/features/drawer/SecuritySection.tsx` — `SecurityFinding` and `SecurityChecks`, shared with the catalog's section
- `apps/manager/src/interface/src/state/analysis-actions.ts` — the question, the call and what the tab keeps
- `apps/manager/src/interface/src/api/demo/analysis.ts` — sample results (R8)

## Tests

- `apps/manager/tests/agent/analysis.test.ts` — R1: refused without the key, nothing stored or read; R2: free path, unknown key and other shapes are argument errors, each `error`, one at a time, `SA_NO_NET`; R3: skill, plugin, folder, agent file and connector, with no value of `env` and no argument in the answer; R5: the commit and the facts of an address on a local repository, the policy and the blocked item; R7: not one file changes in the home folder; R10: stopped in the middle of a query, or with the result ready.
- `packages/core/test/analyze-outside.test.ts` — R10: a download stopped halfway leaves no folder.
- `apps/manager/tests/agent/confirmation.test.ts` — `analyze` and `stopAnalysis` are among the calls that need the key.
- `apps/manager/tests/interface/analysis.test.tsx` — R3: which sources have the tab; R4: what each button sends, and cancel sends nothing; R5: every part of the result, with a file name and a snippet in HTML shown as text; R6: the refused format; R7: the note after the version changed; R9: no promise in any text; R10: the button that stops, asked once, and the one of another window.

## Known failures

- A connector is checked by its command and by its package in the registry and in OSV. The code of the package is not read.
- A connector kept in the library shows the command the library describes. If the description is not the whole command, the package may not be found in it.
- An address can take up to 3 minutes to download and 2 more to ask about packages. A stop asked while the files are being read, which takes seconds, counts when that reading ends.
- The seal of the result does not show in the Installed list, and an item of the private catalog has no analysis here.
