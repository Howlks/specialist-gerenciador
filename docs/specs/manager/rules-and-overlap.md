# Rules and overlap screen

> Status: ready · Area: manager

## What it does

The "Regras" ("Rules") screen has two tabs. "Regras e instruções" shows, for each AI on the computer, the instruction and rule files it reads, what each one costs in every conversation and what it brings in. "Sobreposição" shows what is repeated between the AI's global folder and the projects, and what to do. The rules are the core's (`core/rules-and-instructions.md`, `core/cross-project-overlap.md`), the same the terminal's `rules` and `overlap` use.

## Rules

**The screen**
R1. The menu has "Regras" after "Perfis". The screen opens on the first tab; the tabs follow the keyboard of `installed-screen.md` R30.

**Rules and instructions**
R2. `rules(project)` only reads and needs no window key. It gives each present AI with its files (name, kind, path with `~`, state, tokens now, tokens if on, what it brings in, why it cannot be read) and the total always loaded, the files of other tools that none of these AIs reads, and the known projects.
R3. The projects are the folders of the usage index (`usage.md` R23), under the rules of `hooks-and-permissions.md` R1. The window gets an id for each (a hash of the path) and sends back only the id: another text is a 400, and an id no longer known reads as no project.
R4. Without a project, only what loads in every conversation shows. With one, its files show too.
R5. Texts from a file (names, reasons) show as plain text.

**Changing**
R6. A project with an AGENTS.md and no CLAUDE.md shows "Criar CLAUDE.md". The confirmation shows the file and its content. `unifyRules` needs the window key, plans again and never writes over a file, a folder or a link: what showed up in the meantime stays, and the window says so. When CLAUDE.md exists and does not read AGENTS.md, the screen shows the line to add and changes nothing.
R7. A rule that can go to the library has "Guardar", and one that is there has "Devolver", except a project's own, which the terminal moves. Both open the confirmation of `profiles-screen.md` R15, with the files that change, the tokens and, when it applies, the cache warning and the policy's reasons. `libraryMove` needs the window key and runs as a queue job, only while the plan is still the one shown. The team policy stops storing what it requires (`core/team-policy.md` R15).

**Overlap**
R8. The comparison reads every project, so it runs in a separate thread (`tools-worker`) and only when the tab opens, on "Ler de novo" or after R9. `overlap()` only reads, needs no key and makes no network request.
R9. After a job that moves an item (`library:` target) the comparison on screen is read again. The rules are read again on each new scan.
R10. Each group shows its names, type, kind, tokens left over, places, uses and the suggestion. No path of a project is changed from here: the only button is "Guardar uma na biblioteca", when the core gives an item to store, and it follows R7. A policy that cannot be read is said on top.
R11. The demo has a sample computer and changes only its memory. Every text exists in Portuguese and English.

## Files

- `apps/manager/src/agent/rules.ts` — `createRules`: the projects, the view and the CLAUDE.md (R2 to R6)
- `apps/manager/src/agent/tools.ts` — `runTool`: the comparison, with `~` paths, and the Git backup (`git-backup-screen.md`); `apps/manager/src/agent/workers/tools-worker.ts` — its thread (R8)
- `apps/manager/src/agent/profiles.ts` — `movePreview` and `moveJob` (R7)
- `apps/manager/src/interface/src/features/rules/RulesScreen.tsx` and `OverlapPanel.tsx` — the two tabs and the confirmation of R6
- `apps/manager/src/interface/src/features/profiles/ProfileModal.tsx` — the confirmation of R7
- `apps/manager/src/interface/src/state/rules-actions.ts` — the reads; an older answer never replaces a newer one
- `apps/manager/src/interface/src/api/demo/rules.ts` — the demo (R11)

## Tests

- `apps/manager/tests/agent/rules-and-overlap.test.ts` — on a fake home: the reads write nothing and need no key; the project's files and ids; the CLAUDE.md created once and never over a file; a rule stored and brought back, a plan that changed, nothing to move, a policy that stops it; the comparison with a project of `.claude.json` (R2 to R8)
- `apps/manager/tests/interface/rules-and-overlap.test.tsx` — on the demo: the files and the buttons, what each confirmation sends, a refusal, no answer, the comparison read only when its tab opens, and the button only with an item to store (R1 to R10)

## Known failures

- The projects of the first tab come from the usage index and those of the second from `.claude.json`: a project may show in only one.
- A project's own rule is stored and brought back only by the terminal.
- Outside this spec: editing a file from the window, and deleting a project's copy.
