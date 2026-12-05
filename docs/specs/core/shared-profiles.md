# Shared profiles

> Status: ready · Area: core

## What it does

The user exports a context controller profile as a code: the items that stay enabled, the ones that stay stashed and a note on what it is for. The receiver sees the preview (what it installs, what it enables and stashes, the context cost and the security seals) and only then confirms. Format, export and import in the terminal, only in Claude Code. Suggestion by task belongs to `planned/advisor.md`. What is left for other specs is in "Known failures", as "Outside this spec".

## Rules

**`SAP-` code (`SA-` does not change)**
R1. The shared profile is `{ versao: 1, id, nome, nota, palavras[], categorias[], ligados[], guardados[] }` (`SharedProfile`; the keys are a wire format, the same as the library's `SharedProfile`). `ligados` and `guardados` are catalog ids: the ones the profile keeps enabled and the ones it installs and leaves in the library. `nota` is the profile's description (`descricao` in `perfis.json`).
R2. `encodeProfile` generates `SAP-` plus the base64url (without `=`) of the JSON, with the keys in that order and no spaces: the same profile gives the same code. `decodeProfile` returns the profile or `{ error: 'shape' | 'version' }`. Both run in the browser and in Node, without `Buffer`.
R3. `decodeProfile` gives `shape` when: the text (trimmed) is over 12000 characters; the prefix is not `SAP-` (in any case); the base64, the UTF-8 or the JSON cannot be read, or the JSON is not an object; `versao` is not an integer of 1 or more; `id` does not match `^[a-z0-9][a-z0-9-]{0,31}$`; `nome` does not have 1 to 40 letters or `nota` 1 to 280; there are more than 60 `palavras` or 20 `categorias`, or one of them does not have 1 to 24 characters with no space; `ligados` and `guardados` add up to fewer than 1 or more than 100 ids, repeat an id (inside one list or across both) or have an id outside `^[a-z0-9][a-z0-9._-]{0,63}$`. A control character in `nome` and `nota` becomes a space and their ends are trimmed before counting. One bad field invalidates the whole code. `sharedProfileProblem` names the first field outside these limits.
R4. The `SA-`, `PLUG-` and `PAC-` codes stay as they are (`core/setup-codes.md` R1 to R9). A `SAP-` gives `isSetupCode` false and `decodeCode` `[]`, and `readLink` rejects it: no current reader reads it as a list of items. `decodeProfile` of `SA-`, `PLUG-`, `PAC-` or of text with no prefix gives `shape`.
R5. Greater than 1, `versao` gives `version`, without reading the rest. With `versao` 1, a field the reader does not know is ignored and does not come back on export. A change that breaks the format bumps `versao`; the prefix does not change.
R6. The build rejects an item or pack id that starts with `sap-`, in any case, as it already does with `sa-`, `pac-` and `plug-` (`core/setup-codes.md` R7).
R7. `issueCode` only extracts an `SA-`, `PLUG-` or `PAC-` code that is not glued to a letter, digit, `_` or `-`: from `SAP-abc-SA-defg` it does not extract `SA-defg` (`operations/community-showcase.md` R3, `core/setup-codes.md` R10).

**Export**
R8. `specialist-agent profile export <id>` prints the code of the profile (default or the user's own) in the format of `--format` (R10). It writes nothing and makes no network request. With no id, or with more than one, it is a usage error; an unknown id gives "Perfil desconhecido" with the list, like `profile <name>` (`core/controller-profiles.md` R7).
R9. `ligados` are the ids from `itensCatalogo` and `incluir` that exist in the loaded catalog; `guardados`, those from `excluir` that exist in it; case-insensitive, written as the catalog writes them, in the profile's order, without repeating (`sharedFromProfile` in the library). An id on both lists stays only in `guardados`. Only items that go into the AI (`AI_KINDS`: skill, plugin, mod, MCP connector) stay: a program (`app`, `cli`, `lib`) does not enter the context, so a profile cannot enable or stash it. What is not a catalog id (a local item, a loose name) and the programs are left out, and the command says how many and which.
R10. `--format` takes `sap` (the default, the code of R2) or `sa`, in any case; any other value is a usage error. With `sa`, it prints only the `SA-` code with the same ids (`ligados`, then `guardados`), for the site and today's showcase, and says that this one does not carry the note nor what stays enabled.
R11. It exits with 1, without printing a code, when: no catalog is loaded; the profile has no `descricao`; `ligados` and `guardados` add up to 0 or more than 100; any other field breaks R3 (the message names it).

**Receive and preview**
R12. `specialist-agent profile import <code>` exits with 1 and changes nothing when: `decodeProfile` gives `shape` (if the text is an `SA-`, the message says to use `install`); it gives `version` (the message asks to update Specialist Agent); no catalog is loaded; some id is not in the loaded catalog (it lists the ids and suggests `--update`, like `core/cli-install.md` R25). With `--update`, the catalog is downloaded first and both the controller and the preview use it.
R13. The received profile id never overwrites an existing one: if it is already a default profile, a user's own profile or a reserved word (R25), it gets `-2`, `-3`... until it is free, cut to fit in 32 characters (`freeProfileId`).
R14. It only works for Claude Code. Without `--ai`, it is `claude`; any other value (`cursor`, `codex`, `all`) is a usage error.
R15. The preview comes before any question. **Installs**: the `install` plan (`printPlan`) for the ids on both sides, with their dependencies (`sharedSides`), that no item of `items('claude')` has as `catalogId`. A dependency already in Claude Code is not planned again. With none, it says everything is already installed.
R16. **Enables and stashes**: the already-installed ones come from the simulation of the code's profile (`applyProfile` with `simulate`): what it turns on, what it stashes and what stays (pinned or with hooks). The ones to install come from the code's list: "Instala e deixa ligado" and "Instala e guarda na biblioteca". A dependency of an enabled item is enabled too; one that only serves a stashed item also stays stashed.
R17. **Context**: shows the simulation's `savings` in tokens (only what the user already has) and the weight of the new items that stay enabled: the sum of the estimated tokens the build writes on the item (`tok`, `planned/advisor.md` R18), with `~` on the number (`catalogWeight`). An item without an estimate counts as 0 and the preview says how many there are.
R18. **Security**: each item to install comes out with its seal (`itemSeal`: `seg.revisado.nivel`, otherwise `seg.nivel`; shown as `analisado`, `atenção` or `risco`; with none, `sem selo`) and the advanced-use mark. The advanced-use warnings come before the question, as in `install` (`printAdvanced`). If any item to install has the seal `risco`, `import` prints the preview, lists the ids at `risco`, says that another person's code does not install an item at `risco` and exits with 1, without asking, also with `--dry-run`; nothing is written or installed and no flag unlocks it. A `risco` item that is already installed does not count.
R19. The preview only reads: catalog, inventory and `perfis.json`. It does not write or make network requests (only `--update` downloads the catalog). `--dry-run` prints the preview and exits with 0, without asking, except in the `risco` case (R18).

**Confirm and apply**
R20. After the preview, it asks `[s/N]` (with the advanced-use text when there is one). There is no `--yes` in `profile`: the question always comes. Any answer other than yes (or no input) exits with 0 and leaves the disk unchanged, `perfis.json` included.
R21. With yes, in this order: (1) writes the profile in `perfis.json` with `saveProfile` (`itensCatalogo` with `ligados` and their dependencies, `excluir` with `guardados` and the dependencies only they need, empty `incluir`, `nota` in `descricao`), keeping the other keys and `versao: 1`; (2) runs the plan, if there is one; (3) only with no `failed` or `manual` item and every id that goes into the AI (R9) in the re-read inventory, applies the profile (`applyProfile`) and shows the result like `profile <id>`. Otherwise it does not apply, says what is missing and that `profile <id>` applies it later, and exits with 1.
R22. Nothing in the code becomes a command or a path: the plan comes only from catalog items, by id. `nome`, `nota`, `palavras` and `categorias` are printed text and `matches` rule input.
R23. The written profile works like any other: `profile <id>`, `profile --restore` (`core/controller-profiles.md` R6) and `profile export`. The installed items stay after `--restore`.

**Local profile**
R24. `incluir` and `excluir` also match the item's catalog id (`catalogId`), case-insensitive; `excluir` still wins. It is the library's rule since specialist-context 2.2.0 (`core/controller-profiles.md` R1).
R25. `export` and `import` are reserved words, like `pin` and `unpin` (`core/controller-profiles.md` R5); they have no Portuguese name. `profile` accepts `--update` (only `import` uses it) and `--format` (only `export` uses it); the flag outside its action is a usage error, and so is `--restore` with either action (`core/cli-commands.md` R1).
R26. `profile import` and `profile export` do not talk to the local agent or the window: the confirmation is the terminal question (R20).

## Files

- `packages/core/src/codes.ts:59` — `SharedProfile`; `:88` — `sharedProfileProblem`; `:115` — `encodeProfile`; `:120` — `decodeProfile` (R1 to R5)
- `packages/core/src/catalog.ts:16` — `CODE_PREFIX_RE` with `sap` (R6); `scripts/validate.mjs:57` — the build's message; `scripts/community.mjs:31` — `issueCode` (R7)
- `packages/cli/src/commands/profile-share.ts:68` — `exportProfile`; `:44` — `inContext` (R8 to R11)
- `packages/cli/src/commands/profile-share.ts:139` — `importProfile`: preview, question and the order of R21; reuses `printPlan` and `printAdvanced` (`packages/cli/src/install/print.ts`) and `executePlan` (R12 to R22, R26)
- `packages/cli/src/commands/profile.ts:17` — `PROFILE_ACTIONS`; `:20` — `checkProfileFlags`; `:92` — `cmdProfile`, the `--update` catalog; `packages/cli/src/args.ts:103` — `profile` flags (R25)
- `packages/cli/src/context-controller.ts:25` — `openController` receives the catalog (R12)
- In the library (specialist-context 2.2.0): [share.ts](https://github.com/Howlks/specialist-agent/blob/v2.2.0/src/core/controller/share.ts) (`sharedFromProfile`, `sharedSides`, `profileFromShared`, `freeProfileId`, `itemSeal`, `catalogWeight`) and `saveProfile` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.2.0/src/core/node/controller/controller.ts) (R9, R13, R16 to R18, R21, R24)

## Tests

- `packages/core/test/profile-code.test.ts:31` — round trip and same code (R1, R2); `:46` — one case per `shape` reason (R3); `:83` — control becomes a space (R3); `:90` — `versao` 2 and the unknown field (R5); `:98` — no reader of `SA-` lists takes a `SAP-` (R4)
- `apps/web/test/data.test.ts:242` — `sap-x` rejected, `sapo` accepted (R6); `apps/web/test/community.test.ts:48` — `SAP-abc-SA-defg` gives no code (R7)
- `packages/cli/test/profile-share.test.ts:148` — `ligados`, `guardados`, what was left out and nothing written (R8, R9); `:159` — `--format` (R10); `:169` — usage errors and unknown id (R8); `:176` — the exit-1 cases (R11)
- `packages/cli/test/profile-share.test.ts:194` — each exit 1 of R12; `:209` — `--ai cursor`, `--yes` and the flags outside their action (R14, R20, R25); `:224` — the preview with `--dry-run`, where the id video becomes video-2 (R13, R15 to R19); `:253` — `risco` with and without `--dry-run`; `:269` — `risco` already installed (R18)
- `packages/cli/test/profile-share.test.ts:277` — "no" (R20); `:288` — "yes" writes, runs only catalog ids, applies, `export` and `--restore` (R21 to R23); `:326` — nothing to install; `:336` — `failed` and `manual`; `:348` — an item missing after the install (R21)
- Every test of `packages/cli/test/profile-share.test.ts` replaces `fetch` by one that fails and checks it was never called (R19, R26). The library's own tests: `test/core/shared-profiles.test.ts` (R24).

## Known failures

- The catalog has no token cost yet: `tok` belongs to `planned/advisor.md` R18. Until then R17 adds 0 and says how many items have no number.
- The plan of `profile import` has no hardware data (`pc: null` in `packages/cli/src/commands/profile-share.ts:186`): a program that comes as a dependency gets the "Não sei se rodam no seu PC" warning, and a program already on the computer is planned again, because only items that go into the AI are in the controller's inventory.
- The catalog's install commands put everything in Claude Code (`packages/core/src/plan.ts:135`): hence R14. Outside this spec: applying and installing the profile in Cursor and Codex (owner: `manage-cursor-and-codex`).
- The site does not read `SAP-`: `codeIds` uses `decodeCode` (`apps/web/src/lib/codes.ts:9`) and the paste field shows `import.bad` (`apps/web/src/features/packs/ImportCode.tsx:16-19`). Outside this spec: reading `SAP-` on the site, the showcase by task and the "funcionou?" (owner: `profile-showcase`).
- Outside this spec: receiving the profile and confirming in the window, and the preview through MCP; today only the terminal asks (R26). No owning spec yet: `profiles-screen` leaves it out; when one exists, it follows the confirmation of `planned/profiles-screen.md` R19 to R22.
- Outside this spec: the profile's `ferramentas` (`planned/per-tool-profile.md` R1) does not go into the `SAP-`: the format of R1 does not have the field, and `profile import` only writes ids. No owning spec yet; adding it needs `versao` 2.
- Outside this spec: an item that is not from the catalog (`repo@commit`) in the profile; today R9 leaves it out. Owner: `analyze-outside-item`, after `planned/security-phase-2.md` R1 to R3.
- `perfis.json` does not sync between computers (`packages/sync/src/profile.ts:57-68`). The new texts call what Drive keeps "conta sincronizada"; "perfil" is only the controller's.
