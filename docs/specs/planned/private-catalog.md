# Private catalog next to the public one

> Status: planned · Area: core

## What it does

The user or the team points Specialist Agent at their own Git repository, with items and packs in the same format as the catalog. They show up together with the public ones, marked as private, and a pack can mix the two. Access is the user's own Git access: the project does not read or keep credentials. It builds on `pro instalar` (`core/cli-pro.md`), which downloads agent and skill folders from a fixed repository and stays as it is.

## Rules

**Point to the repository (terminal)**
R1. The `privado` command is always on, with no build key, plan or `SPECIALIST_PRO_REPO`. `specialist-agent privado adicionar <url>` only accepts `https://host/caminho` with no user, password, `?` or `#`. Any other address (`http`, `ssh`, `git@`, with `token@`; `ssh` is not accepted) exits with 1 before running Git; with a user or password, the message says to use `gh auth login` and `gh auth setup-git`. The `--sim` flag works in `adicionar` and `remover`.
R2. Without Git, it exits with 1 (`core/cli-pro.md` R5). Before downloading, it shows the address, warns that installing an item runs the catalog's commands on this computer and that the AI connected through the connector sees the items' names and summaries, and asks "Continuar? [s/N]" (yes is not the default). `--sim` skips the question. With no terminal and no `--sim`, it exits with 1 without writing. Any answer other than yes: "Nada foi gravado", exit 0.
R3. It clones with `git clone --depth 1 <url> ~/.specialist-agent/privado`, with `GIT_TERMINAL_PROMPT=0` (`core/cli-pro.md` R6 and R16). Without access, it explains `gh auth login` and exits with 1. No code reads, writes or passes on credentials.
R4. It only writes `~/.specialist-agent/privado.json` (`{ "versao": 1, "url": "<url>" }`) if the root `catalog.json` passes R9 to R12. Missing file, over 5 MB (size in bytes), bad JSON or with problems: it shows up to 5 problems, deletes the new folder, writes nothing and exits with 1. Passed: it shows the number of items and packs and exits with 0.
R5. One private catalog at a time: with `privado.json` present, `adicionar` exits with 1 and says to run `remover`.
R6. `privado atualizar` runs `git pull --ff-only` in the folder and checks again. Without access, it uses the copy and warns (`core/cli-pro.md` R7). If the pulled catalog does not pass, it shows the problems and exits with 1. With no catalog configured, it exits with 1.
R7. `privado remover` asks "Continuar? [s/N]" (`--sim` skips), deletes `privado.json` and the `privado/` folder and exits with 0. It does not uninstall anything: what came from it stays on the computer, with no link to the catalog.
R8. `privado` with no action shows the address, the numbers and the problems, or "Nenhum catálogo privado.", and exits with 0. Unknown action: usage message and exit 1. No `privado` command makes a network request other than `git`.

**Merge with the public one**
R9. Reading uses no network: it reads `privado.json` and the folder's `catalog.json`. Without `privado.json`, unreadable or without the folder: no private catalog and no error. The private file only requires `versao` and at least one item or one pack. Missing `categorias`, `tipos`, `ambientes`, `prerequisitos` and `temas` come from the public one; on the same key, the public text wins. Changes `core/catalog-validate-download.md` R3.
R10. The check (`catalog-validate-download.md` R4 to R7 and R17) runs on the already-merged catalog. `deps`, `req.from` and `mods` of a private item or pack accept a public id: a pack can mix the two or have only public ids. The public one stays valid on its own and never points to the private one.
R11. A private item or pack id that repeats one in the public catalog or in the private one itself, or that starts with `sa-`, `pac-` or `plug-` in any case (`catalog-format.md` R6), leaves the whole private catalog out, with the ids in the message.
R12. Any problem from R9 to R11 leaves the whole private catalog out and the public one intact. The terminal's catalog commands warn in a yellow line, with up to 5 problems; without `privado.json`, they warn nothing.
R13. Each private item and pack gets `privado: true`, and the file's value is ignored. `seg`, `gh` and `official` of the item and `house` of the pack are dropped; `avancado`, `risco` and `rede` count. The private ones go at the end of `itens` and `pacotes`; `site`, `atualizadoEm` and `limiteEstrelas` come from the public one. `~/.specialist-agent/catalog.json` never receives the private one. Changes `core/catalog-format.md` R4.

**Terminal and MCP connector**
R14. `loadCliCatalog` returns the merged catalog and `privado` (`itens`, `packs`, `problemas`). `catalogo`, `combos`, `instalar`, `abrir`, `link` and the connector start to see the private ones. `--atualizar` downloads only the public one and merges again. The connector reads at startup: a new private catalog only applies after restarting it.
R15. `catalogo` and `combos` show "privado" on the item and on the pack, in the list and in the detail, and never "Analisado" ("Analyzed"). In the connector, `private: true` on the cards of `search_catalog` and `get_item` and on the packs of `list_packs`; `security` stays `null`. Changes the tool table in `core/mcp-connector.md` (fields of `search_catalog`, `get_item` and `list_packs`). Without `seg`, the private item does not get the label from `planned/security-phase-2.md` R13.
R16. `isNew` is false for a private item: `catalogo` does not hide it without `--todos` (`core/cli-commands.md` R7) nor mark it as new. The plan's new-projects warning does not cite it (`core/install-plan.md` R22). Instead, the plan carries "Itens privados, sem verificação do Specialist Agent: (os nomes). Confira o código antes de instalar." The window receives the warning from the core and only puts the text in its own language (`apps/gerenciador/src/interface/src/features/plan/planWarnings.ts:6`).
R17. `combos <pack>` prints the `SA-` code with only the public ids and says how many private ones were left out. A pack with only private items prints no code.

**Manager**
R18. The agent reads the private catalog (R9 to R13) at start, in each `refreshRemote` round and in the `scan` call, and merges it with the current public one. A new public catalog is merged again before the `catalog` event. If the content changed, it sends the `catalog` event. `boot` carries `privado`; with problems, the agent writes to the log. It does not run `git`, does not write `privado.json` and does not write `catalog.json`. Changes `manager/catalog-and-feed.md` R1, R2 and R6.
R19. The window shows "Privado" on the Discover and Packs cards and in the drawer. A private item has no security section (`manager/drawer-and-media.md` R12) nor the "novo" mark (`manager/discover-screen.md` R13 and R14), and the plan carries the warning from R16.
R20. Installing a private item or pack follows the usual path: plan and window key (`manager/window-confirmation.md` R1 to R3). A request from the terminal or the connector with a private id becomes a pending request (R16 there). A mixed pack goes in a single plan.
R21. The computer snapshot that goes to Drive leaves out what is linked to a private item: name and id do not leave the computer. Changes `manager/google-account.md` R7.

## Files

- `packages/core/src/catalogo-privado.ts` (new) — `validarUrlPrivada` (R1) and `juntarPrivado`: dictionaries, check, ids, `privado: true` and dropped fields (R9 to R13)
- `packages/core/src/node/privado.ts` (new) — reads `privado.json` and the folder's `catalog.json`, with the 5 MB limit (R4, R9)
- `packages/core/src/catalog.ts:201` — `isNew` false for private (R16); `packages/core/src/plan.ts:160` — private items warning
- `packages/cli/src/commands/privado.ts` (new); `packages/cli/src/args.ts:9`, `:11`, `:78` and `packages/cli/src/run.ts:76` — command, alias `private` and `sim` flag (R1 to R8)
- `packages/cli/src/pro/repo.ts:46` — extract `syncGit(url, dir, env)`; `syncProRepo` calls it with the address from `:56` and does not change. The folder comes as a parameter, because `PRO_DIR` (`:20`) uses the real folder
- `packages/cli/src/context.ts:47`, `:55` — `loadCliCatalog` and `getCatalog` merge (R14)
- `packages/cli/src/commands/catalogo.ts:41`, `packages/cli/src/commands/item-lines.ts:10`, `packages/cli/src/commands/combos.ts:46` — mark, `--todos` and code without private ones (R15 to R17); `packages/cli/src/mcp/tools.ts` — `private` (R15)
- `apps/gerenciador/src/agente/controller.ts:64`, `:234`; `apps/gerenciador/src/agente/catalog.ts:25`; `apps/gerenciador/src/agente/rpc.ts:89`, `:107` — reading, new merge, `boot` and `scan` (R18)
- `apps/gerenciador/src/agente/account/snapshot.ts:8` — `installedMap` without private ones (R21)
- `apps/gerenciador/src/interface/src/lib/catalog.ts:55`, `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:43`, `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24`, `packages/core/src/plan.ts:175` — mark and warning (R19)

## Tests

- **Point:** `packages/cli/test/privado.test.ts` (new) — addresses rejected without calling Git (`http`, `ssh`, `git@`, `u:p@`, `?token=`, `#x`); without Git and without a terminal without `--sim`; with a local Git repository made in the test and a fake home folder: `adicionar` writes, an invalid catalog deletes the folder and does not write, a second `adicionar` refuses, `atualizar` without access uses the copy, `remover` deletes and does not uninstall; `fetch` replaced by one that fails changes nothing (R1 to R8).
- **Merge:** `packages/core/test/catalogo-privado.test.ts` (new) — private catalog with only packs of public ids; mixed pack; `deps` to a public item; repeated id, `sa-` id, unknown `tipo` and a 5 MB file leave the private catalog out with the public one unchanged; `privado: true`, `seg` and `gh` dropped, `risco` kept; cache `catalog.json` without the private one (R9 to R13).
- **Terminal and connector:** `packages/cli/test/privado.test.ts` — `catalogo` lists private without `--todos`; `private: true` and `security: null` in `search_catalog`, `get_item` and `list_packs`; plan warning; `combos` prints the code without private ones (R14 to R17).
- **Manager:** `apps/gerenciador/tests/agente/privado.test.ts` (new) — reads at start, in `scan` and merges again with a new public catalog, without git and without writing; `install` without the key gives 403 and keeps the request; `installedMap` without private (R18, R20, R21). `apps/gerenciador/tests/interface/privado.test.tsx` (new) — "Privado" mark, no seal and no "novo" (R19).

## Known failures

- `syncProRepo` only builds a `github.com` address (`packages/cli/src/pro/repo.ts:56`) and `PRO_DIR` uses the user's real folder (`:20`).
- `validateCatalog` requires `categorias`, `tipos`, `ambientes` and `prerequisitos` (`packages/core/src/catalog.ts:58`) and that `deps` and `mods` exist in the same file (`:85`, `:95`): a private catalog today cannot have a mixed pack.
- `isNew` uses `gh.estrelas`, which is 0 without a check: a private item would come out hidden from `catalogo` and marked as new (`packages/core/src/catalog.ts:201`, `packages/cli/src/commands/catalogo.ts:41`, `apps/gerenciador/src/interface/src/lib/catalog.ts:55`).
- The terminal's install step runs `git` without `GIT_TERMINAL_PROMPT=0` (`packages/cli/src/install/execute.ts:94`): Git may ask for a password in the terminal. The manager runs with `GIT_TERMINAL_PROMPT=0` and `GCM_INTERACTIVE=never` (`apps/gerenciador/src/agente/exec.ts:121`): a private `repo` or `skilldir` only installs with the credential already stored, otherwise the step fails.
- The computer snapshot sends the name and id of everything linked to a catalog item (`apps/gerenciador/src/agente/account/snapshot.ts:11-12`).
- `combos` prints the code with all the `mods` (`packages/cli/src/commands/combos.ts:46`); an id that another person's catalog does not have is dropped by the reader (`packages/core/src/resolve.ts:41`).
- The connector reads the catalog once, at startup (`packages/cli/src/mcp/server.ts:63`).
- suspected: a private item with the same `repo` as a public one makes both links ambiguous and the installed thing loses its `itemId`, because `one` only accepts a single answer (`apps/gerenciador/src/agente/catalog.ts:125`, `:136`; `scan-installed.md` R9).
- suspected: `git pull --ff-only` on a shallow clone fails if the remote history is rewritten, and the command goes on with the old copy, with only a warning (`packages/cli/src/pro/repo.ts:52-53`).
- It is built in two deliveries: first R1 to R17 (terminal, check and connector), then R18 to R21 (manager). Until the second, `open_in_app` returns `unknown` for a private id, because the agent does not know it (`apps/gerenciador/src/agente/controller.ts:228`).
- Outside this spec: the Settings screen to add, update and remove the private catalog (no owning spec yet).
- Outside this spec: more than one private catalog and auto-update by the agent (no owning spec yet).
- Outside this spec: `ssh` address (`git@host:dono/repo.git`), because the key passphrase hangs without a terminal with `GIT_TERMINAL_PROMPT=0` (no owning spec yet).
- Outside this spec: local security check of the private items (`planned/analyze-outside-item.md`).
- Outside this spec: the advisor suggesting private items (`planned/advisor.md`).
