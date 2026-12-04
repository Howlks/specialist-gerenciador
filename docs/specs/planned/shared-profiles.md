# Shared profiles

> Status: planned · Area: core

## What it does

The user exports a context controller profile as a code: the items that stay enabled, the ones that stay stashed and a note on what it is for. The receiver sees the preview (what it installs, what it enables and stashes, the context cost and the security seals) and only then confirms. This is the first slice: format, export and import in the terminal, only in Claude Code. Suggestion by task belongs to `planned/advisor.md`. What is left for other specs is in "Known failures", as "Outside this spec". It is built in four PRs, in this order: (1) R1 to R7; (2) R24, R25, R8 to R11; (3) R12 to R19; (4) R20 to R23 and R26.

## Rules

**`SAP-` code (`SA-` does not change)**
R1. The shared profile is `{ versao: 1, id, nome, nota, palavras[], categorias[], ligados[], guardados[] }`. `ligados` and `guardados` are catalog ids: the ones the profile keeps enabled and the ones it installs and leaves in the library. `nota` is the profile's `descricao` (`core/controller-profiles.md` R2).
R2. `encodePerfil` generates `SAP-` plus the base64url (without `=`) of the JSON, with the keys in that order and no spaces: the same profile gives the same code. `decodePerfil` returns the profile or `{ erro: 'forma' | 'versao' }`. Both run in the browser and in Node, without `Buffer`.
R3. `decodePerfil` gives `forma` when: the text is over 12000 characters; the prefix is not `SAP-` (in any case); the base64 or the JSON cannot be read; `id` does not match `^[a-z0-9][a-z0-9-]{0,31}$`; `nome` does not have 1 to 40 letters or `nota` 1 to 280; there are more than 60 `palavras` or 20 `categorias`, or one of them does not have 1 to 24 characters with no space; `ligados` and `guardados` add up to fewer than 1 or more than 100 ids, repeat an id (inside one list or across both) or have an id outside `^[a-z0-9][a-z0-9._-]{0,63}$`. A control character in `nome` and `nota` becomes a space. One bad field invalidates the whole code.
R4. The `SA-`, `PLUG-` and `PAC-` codes stay as they are (`core/setup-codes.md` R1 to R9). A `SAP-` gives `isSetupCode` false and `decodeCode` `[]`, and `readLink` rejects it (`packages/core/src/link.ts:29`): no current reader reads it as a list of items. `decodePerfil` of `SA-`, `PLUG-`, `PAC-` or of text with no prefix gives `forma`.
R5. `versao` must be an integer. Greater than 1 gives `versao`, without reading the rest. With `versao` 1, a field the reader does not know is ignored and does not come back on export. A change that breaks the format bumps `versao`; the prefix does not change.
R6. The build rejects an item or pack id that starts with `sap-`, in any case, as it already does with `sa-`, `pac-` and `plug-` (`core/setup-codes.md` R7).
R7. `issueCode` only extracts an `SA-`, `PLUG-` or `PAC-` code that is not glued to a letter, digit, `_` or `-`: from `SAP-abc-SA-defg` it does not extract `SA-defg` (`operations/community-showcase.md` R3). Already in place (`core/setup-codes.md` R10).

**Export**
R8. `specialist-agent profile export <id>` prints the code of the profile (default or the user's own) in the format of `--format` (R10). It writes nothing and makes no network request. With no id it is a usage error; an unknown id gives the error of `core/controller-profiles.md` R17.
R9. `ligados` are the ids from `itensCatalogo` and `incluir` that exist in the loaded catalog; `guardados`, those from `excluir` that exist in it; case-insensitive, in the profile's order, without repeating. An id on both lists stays only in `guardados`. What is not a catalog id (a local item, a loose name) is not included, and the command says how many were left out.
R10. `--format` takes `sap` (the default, the code of R2) or `sa`; any other value is a usage error. With `sa`, it prints only the `SA-` code with the same ids (`ligados`, then `guardados`), for the site and today's showcase, and says that this one does not carry the note nor what stays enabled.
R11. It exits with 1, without printing a code, when: no catalog is loaded; the profile has no `descricao`; `ligados` and `guardados` add up to 0 or more than 100.

**Receive and preview**
R12. `specialist-agent profile import <code>` exits with 1 and changes nothing when: `decodePerfil` gives `forma` (if the text is an `SA-`, the message says to use `install`); it gives `versao` (the message asks to update Specialist Agent); some id is not in the loaded catalog (it lists the ids and suggests `--update`, like `core/cli-install.md` R25).
R13. The received profile id never overwrites an existing one: if it is already a default profile, a user's own profile or a reserved word (R25), it gets `-2`, `-3`... until it is free, cut to fit in 32 characters.
R14. It only works for Claude Code. Without `--ai`, it is `claude` (Claude Code's id in the controller, `core/controller-adapters.md`); any other value is a usage error.
R15. The preview comes before any question. **Installs**: the `install` plan (`printPlan`, with dependencies) for the ids on both sides that no item of `items('claude')` has in `catalogo`. With none, it says everything is already installed.
R16. **Enables and stashes**: lists the items that stay enabled and the ones that stay stashed with the profile written. The already-installed ones come from the simulation of `profilePlan` with the code's profile; the ones to install come from the code's list. A dependency of an enabled item is enabled too; one that only serves a stashed item also stays stashed.
R17. **Context**: shows the simulation's `economia` in tokens (only what the user already has) and the weight of the new items that stay enabled: the sum of the estimated tokens the build writes on the item (`tok`, `planned/advisor.md` R18), with `~` on the number. An item without an estimate counts as 0 and the preview says how many there are.
R18. **Security**: each item to install comes out with its seal (`seg.revisado.nivel`, otherwise `seg.nivel`: `ok`, `atencao` or `risco`; with none, `sem selo`) and the advanced-use mark. The advanced-use warnings come before the question, as in `install` (R8 there). If any item to install has the seal `risco`, `import` prints the preview, lists the ids at `risco`, says that another person's code does not install an item at `risco` and exits with 1, without asking, also with `--dry-run`; nothing is written or installed and no flag unlocks it. A `risco` item that is already installed does not count.
R19. The preview only reads: catalog, inventory and `perfis.json`. It does not write or make network requests (only `--update` downloads the catalog). `--dry-run` prints the preview and exits with 0, without asking, except in the `risco` case (R18).

**Confirm and apply**
R20. After the preview, it asks `[s/N]` (with the advanced-use text when there is one). There is no `--yes` in `profile`: the question always comes. Any answer other than yes exits with 0 and leaves the disk unchanged, `perfis.json` included (`snapshot`).
R21. With yes, in this order: (1) writes the profile in `perfis.json` (`itensCatalogo` with `ligados` and their dependencies, `excluir` with `guardados` and the dependencies only they need, empty `incluir`, `nota` in `descricao`), keeping the other keys and `versao: 1`; (2) runs the plan, if there is one; (3) only with no `failed` or `manual` item and all ids in the re-read inventory, applies the profile (`applyProfile`) and shows the result like `profile <id>`. Otherwise it does not apply, says what is missing and that `profile <id>` applies it later, and exits with 1.
R22. Nothing in the code becomes a command or a path: the plan comes only from catalog items, by id. `nome`, `nota`, `palavras` and `categorias` are printed text and `matches` rule input.
R23. The written profile works like any other: `profile <id>`, `profile --restore` (`core/controller-profiles.md` R11) and `profile export`. The installed items stay after `--restore`.

**Local profile**
R24. `incluir` and `excluir` also match the item's catalog id (`item.catalogo`), case-insensitive; `excluir` still wins. Changes `core/controller-profiles.md` R5.
R25. `export` and `import` are reserved words, like `pin` and `unpin` (`core/controller-profiles.md` R18). `profile` starts accepting `--update` (only `import` uses it) and `--format` (only `export` uses it); the flag outside its action is a usage error. Changes `core/cli-commands.md` R1.
R26. `profile import` and `profile export` do not talk to the local agent or the window: the confirmation is the terminal question (R20).

## Files

- `packages/core/src/codes.ts` — `encodePerfil`, `decodePerfil`, `PREFIXO_PERFIL` (new), with the base64 helpers of `:9-19` (R1 to R5)
- `specialist-context: src/core/controller/compartilhar.ts` (new) — profile to envelope and back, free id, dependencies, seal and weight; pure, runs in the browser (R9, R13, R16 to R18, R21)
- [specialist-context profiles.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/profiles.ts) and [specialist-context profiles.ts:125](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/profiles.ts#L125) — `listed` and `matches` with `item.catalogo` (R24)
- [specialist-context controller.ts:227](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L227) — `profilePlan` accepts a `Profile` besides the name; [specialist-context controller.ts:380](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L380) — `applyProfile` likewise; [specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts) — `saveProfile` (new), next to `changePinned` (R16, R21)
- `packages/cli/src/commands/profile.ts:14` — `PROFILE_ACTIONS` gains the `export` and `import` actions; `packages/cli/src/args.ts:100` — `profile` gains `--update` and `--format` (R8, R10, R12, R25)
- `packages/cli/src/commands/profile-share.ts` (new) — preview, question and the order of R21; reuses `printPlan` and `printAdvanced` (`packages/cli/src/install/print.ts:36`, `:81`) and `executePlan`
- `packages/cli/src/context-controller.ts:12` — `openController` receives the catalog from `--update` (R12)
- `packages/core/src/catalog.ts:15` — `sap` in the reserved prefix (R6); `scripts/community.mjs:31` — `issueCode` (R7)

## Tests

- **Code:** `packages/core/test/core.test.ts` — `SAP-` round trip; same profile, same code; one case per `forma` reason in R3; `versao` 2; new field ignored; control becomes a space; `isSetupCode`, `decodeCode` and `readLink` (`packages/core/test/link.test.ts`) do not read `SAP-` (R1 to R5). `apps/web/test/data.test.ts` — `sap-x` rejected, `sapo` accepted (R6). `apps/web/test/community.test.ts` — `SAP-abc-SA-defg` gives no code (R7).
- **Export:** `packages/cli/test/profile-share.test.ts` (new) — fake home and fake catalog: `ligados`, `guardados` and the count of what was left out; `--format sa` with the same ids; invalid `--format` is a usage error; the three exit-1 cases of R11; nothing written and `fetch` replaced by one that fails (R8 to R11).
- **Preview:** the same file — each exit 1 and the message of R12; id `video` becomes `video-2`; `--ai cursor` is a usage error; the preview carries the plan, the enables and stashes, `economia`, the weight with `~` (and the count of items without an estimate) and each item's seal (with one `sem selo`); an item to install at `risco` prints the preview, exits with 1 without asking, with and without `--dry-run`, and leaves the home unchanged; `--dry-run` without `risco` does not ask, does not call `executePlan` and exits with 0 (`snapshot`) (R13 to R19).
- **Apply:** the same file, with a fake `executePlan` as in `packages/cli/test/advanced.test.ts` — "no" leaves everything unchanged; "yes" writes, runs only the catalog ids (a note with `; rm -rf` is only printed) and applies; a `failed` or `manual` item writes and does not apply, exits with 1; `--yes` gives "não serve para o comando profile" (`packages/cli/src/args.ts:145`); `--restore` afterwards goes back to `antes`; no network request nor request to the local agent (fake `fetch` that fails) (R20 to R23, R26).
- **Local profile:** `packages/core/test/controller-pure.test.ts` — `excluir` and `incluir` by catalog id, `excluir` wins (R24); `profile export` and `import` as an action, not as a profile id; `--format` with `import` and `--update` with `export` are usage errors (R25).

## Known failures

- `listed` only compares the controller id (`ia:tipo:nome`) and the name ([specialist-context profiles.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/profiles.ts)): `excluir: ["<id do catálogo>"]` does not match, and `guardados` would not work without R24.
- `openController` only loads the program's or the cache's catalog (`packages/cli/src/context-controller.ts:12-20`); `--update` does not reach the controller.
- The catalog has no token cost: only `ctx`, in 81 of the 144 items (`data/catalogo.json`), which the site adds up in `apps/web/src/features/setup/resolve.ts:30-39`. Outside this spec: the token estimate in the build belongs to `planned/advisor.md` R18; without it, R17 adds 0 and says how many items have no number.
- The catalog's install commands put everything in Claude Code (`packages/core/src/plan.ts:135`): hence R14. Outside this spec: applying and installing the profile in Cursor and Codex (owner: `manage-cursor-and-codex`).
- The site does not read `SAP-`: `codeIds` uses `decodeCode` (`apps/web/src/lib/codes.ts:9`) and the paste field shows `import.bad` (`apps/web/src/features/packs/ImportCode.tsx:16-19`). Outside this spec: reading `SAP-` on the site, the showcase by task (form, `perfis` in `data/comunidade.json`, curation, screen) and the "funcionou?" by GitHub reactions on the issue, read by the Action that already exists (owner: `profile-showcase`).
- Outside this spec: receiving the profile and confirming in the window, and the preview through MCP; today only the terminal asks (R26). No owning spec yet: `profiles-screen` leaves it out; when one exists, it follows the confirmation of `planned/profiles-screen.md` R19 to R22.
- Outside this spec: the profile's `ferramentas` (`planned/per-tool-profile.md` R1) does not go into the `SAP-`: the format of R1 does not have the field, and `profile import` only writes ids. No owning spec yet; adding it needs `versao` 2.
- Outside this spec: an item that is not from the catalog (`repo@commit`) in the profile; today R9 leaves it out. Owner: `analyze-outside-item`, after `planned/security-phase-2.md` R1 to R3.
- `perfis.json` does not sync between computers (`packages/sync/src/profile.ts:57-68`). The new texts call what Drive keeps "conta sincronizada"; "perfil" is only the controller's.
