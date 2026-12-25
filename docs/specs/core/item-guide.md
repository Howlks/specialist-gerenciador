# Item guide in plain words

> Status: ready · Area: core, site and manager

## What it does

Before installing, the user reads in plain words what the item is, how it works, what changes on the computer and what the security analysis found. The connector also says what was read and what was not. The same sentences show in the site's drawer and item page, in the manager's "Instalar" tab and in the connector, where the AI explains the item before asking to install. A controller profile gets its own explanation in the terminal. The guide is for someone who never installed a developer tool.

## Rules

**What it says**
R1. The text of each kind (what it is, how it works) is in the core (`KIND_GUIDE`, `packages/core/src/guide-texts.ts`), in Portuguese and English, one per key of `kinds`. It says only what is true of every item of the kind; what varies says "can" or "usually". It is not in `data/catalog.json`: a catalog downloaded by an older version keeps the texts, and the four screens read one place.
R2. A kind without a text hides that block, with no error; the rest of the guide stands.
R3. `itemGuide(item, { os, base, home, join, ai, lang, plan })` (`packages/core/src/guide.ts`) builds the guide from the catalog and from `itemSteps`, the same code as the plan. It does not read the disk, use the network or run anything. With `plan`, it uses that status and those steps and computes nothing again.
R4. `effects` has one entry per step, in order: `folder` (`mkdir`, or a clone with `from`), `marketplace`, `plugin`, `skill` (`skills add`), `agents` (the agent files copied, each with its tools, or null when it may use every one), `connector` (`name`, `launch`, with the `--env` variables first, and `remote`, false for a command or an address on this computer), `program` (npm, uv, Homebrew or winget; `inFolder` when it stays in the program's folder), `installer` (a line that downloads and runs), `page`, `manual` (a step the user does) and `command` (anything else). `uv venv`, the checkout of the analyzed commit and a note outside a manual install give no effect. A step no case knows becomes `command`: it never disappears.
R5. The exact path, address or command goes next to its sentence, as the step has it. An installer and a page say that what changes is up to the project, and another command says the catalog does not describe all of it.
R6. A `skip` item has no effects and says nothing changes, with the reason: `blocked` (curation), `os` (no version) or `command` (no install or recipe). A plugin, mod or agent for another AI says it exists only for Claude Code (`CLAUDE_ONLY_KINDS`).
R7. `needs` (prerequisites), `disk`, `access` (`account`, `key` or `paid`) and `models` come from the catalog. What the catalog does not say is not shown.
R8. `read` is `null` without `security`, and the text says nobody read the code. With it, the layers are those of `securityLayers` (`planned/security-phase-2.md` R14), each read or not; the level (the review wins); the alerts (a finding of level `info` is not one); the date and the commit. How much was read, what stayed out and what no analysis checks come from `packages/core/src/security-reading.ts`, the same sentences as the "O que foi lido" ("What was read") block (`operations/full-catalog-scan.md` R11): the guide has no text of its own for them. The summary always says a partial reading or a code that was not read. `version` says whether the install takes the analyzed commit, an exact package version or the author's latest one, and nothing when the data does not say.
R9. A fixed list (`neverChecked`, `security-reading.ts`) says what no analysis of the catalog checks: a trick request in everyday language, what a hook does beyond the known patterns, secrets, and what is inside binary files.
R13. The sentences never use "seguro", "safe" or "secure"; the seal says "analisado" ("analyzed").

**Screens**
R10. Site: the block "Entenda antes de instalar" ("Understand it before you install") is in the overview, after the fit card and before the affiliates, in the drawer and on the item page. The changes follow the system chosen for the scripts (`site/item-drawer.md` R18), with example folders written as that system writes them, and go away for an item in `have`. The last part, "O que a análise achou" ("What the analysis found"), has the summary and the version, and says that what was read is in the Security tab: it is not repeated here.
R11. Manager: the same guide opens the "Instalar" tab, with the real folders of this computer. The changes only show for an item that is not installed. What was read is in the Security tab, as on the site.
R12. The guide only informs: it does not install, enable or write anything.

**Connector**
R14. Before asking to install, the AI explains with the guide. The descriptions and the short ones of `get_item`, `install_plan` and `open_in_app` tell it to, and to say when the code was not read. The explanation does not replace the advanced-use warning (`core/mcp-connector.md` R17).
R16. `get_item` returns `guide`, for the AI that called (Claude Code while it is unknown): `whatItIs`, `howItWorks`, `comesWith` (the ids of its dependencies), `onThisComputer` (`summary`, `changes[]` with `text` and `detail`, `asksFor[]`), `analysis` and `neverChecked`. `analysis` is never `null`: `{ analyzed, summary, coverage, read, notRead, version }`, so the compact answer keeps "not analyzed".
R17. Each item of `install_plan` returns `guide` (`summary`, `changes`, `asksFor`, `analysis`), from the plan already built. `howItWorks` (one text per kind in the plan) and `neverChecked` come once, at the top. The guide and the steps come in the connector's language, so an English answer has no Portuguese step.
R18. `--compact` keeps the guide whole. Neither tool makes a network request or writes to disk because of it.

**Profile, in the terminal**
R19. `profile <id> --explain` prints and exits with 0 without changing anything, also without `--dry-run`. With `--restore`, without a name, with two names or with `pin`, `unpin`, `export` or `import`, it is a usage error. An unknown profile gives the error of `core/controller-profiles.md` R17.
R20. The output has five parts, in order: what it is; how it works; what changes (`showChange`); the files and folders that change, without repetition, and the library folder; the security of what it enables: how many of each seal, in the words of the site (`site/security-and-seals.md` R3): `Analisado`, `Código não lido`, `Revise antes`, `Risco` and `Sem selo`, each item once, with the names of the warnings and risks and `(código não lido)` after one whose code was not read. What is already on is not counted. The titles and sentences follow the language of the terminal (`packages/cli/src/lang.ts`); the change itself (`showChange`) and the profile names come as the library gives them.
R21. Without a catalog, every item counts as "Sem selo", the output says the catalog did not load, and the other parts come out the same.

## Files

- `packages/core/src/guide.ts` — `itemGuide`, `stepEffect`, `guideRead`, `planTexts` (R3 to R8, R17); the English sentences of the plan are `STEP_TX_EN` in `packages/core/src/plan.ts`
- `packages/core/src/guide-texts.ts` — `KIND_GUIDE`, `guideText`, `guideTitles` (R1, R2, R5, R13); `packages/core/src/security-reading.ts` — what was read and `neverChecked` (R8, R9)
- `apps/web/src/features/drawer/ItemGuide.tsx` — the site block (R10)
- `apps/manager/src/interface/src/features/drawer/ItemGuide.tsx` — the manager block (R11)
- `packages/core/src/mcp-guide.ts` — `guideOfItem`, `guideOfPlan` (R14 to R18), shared with the hosted connector (`core/hosted-connector.md` R3); `packages/cli/src/mcp/tools.ts` — `get_item` and `install_plan` return them, and the descriptions
- `packages/cli/src/commands/profile-explain.ts` and `packages/cli/src/commands/profile.ts` — `--explain` (R19 to R21)

## Tests

- `packages/core/test/guide.test.ts` — each effect, skip reasons, a plan already built, what the item asks for, the analysis and the sentences; every item of the catalog, on the three systems and in both languages, has a guide with no promise of safety (R1 to R9, R13)
- `apps/web/test/item-guide.test.tsx` — both languages, the chosen system, an item in `have`, an item without an analysis (R10, R12)
- `apps/manager/tests/interface/item-guide.test.tsx` — both languages, this computer's folder, an installed item (R11)
- `packages/cli/test/cli.test.ts` — "MCP connector": `get_item` explains, `install_plan` carries the guide and no Portuguese step in English, the descriptions (R14 to R18)
- `packages/cli/test/controller.test.ts` — `profile <id> --explain`: the five parts, nothing changed, the usage errors, no catalog (R19 to R21)

## Known failures

- An installer or a project page can change more than the guide lists: the catalog has no record of what each installer writes. The guide says so (R5).
- `needs` names the prerequisites without saying which are missing: only the plan checks the computer. The site cannot check it.
- suspected: the catalog does not record whether the package registry answered (`operations/catalog-security.md` R12), so the packages layer counts as read in a run that skipped the packages.
- Outside this spec: the guide in `list_packs`, in `find_skills` and in `recommend` (the AI calls `get_item` with the id).
- Outside this spec: system tips and "two items that do the same thing". Owner: `system-tips`.
