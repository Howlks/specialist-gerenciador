# Profiles and context screen

> Status: planned · Area: manager

## What it does

A new screen in the window, "Perfis", shows how much each AI (Claude Code, Cursor and Codex) loads in every conversation, lets the user build and edit profiles (which items stay enabled, which stay stashed) and apply a profile or go back to the previous state, always after the user confirms in the window. It is switching from "vídeo" to "web" without opening the terminal. It is built after `advisor.md` (R9 to R11), `per-tool-profile.md` and `guides-and-tips.md` (R14 to R16). Today the manager does not use the core's context controller.

## Rules

**See the cost**
R1. `View` gets `perfis`, between Packs and Usage in the sidebar. The screen has one tab per present AI (`presentes()`, in the order of `IAS`). With none, it shows only the empty state.
R2. `contexto()` (new call, without the key) returns, per present AI, the core's `Resumo` (items, `total`, `biblioteca`, `perfil`), the `recomendacoes`, the `teto` (`advisor.md` R9) and, with `total` above it, the `proposta` (R11 there). The controller uses the agent's `home` and `env`, `projeto: null` and the loaded catalog. It only reads: the snapshot of the files stays the same. Each item comes out only with `id`, `nome`, `tipo`, `tokens`, `custo`, `estimado`, `ligado`, `naBiblioteca`, `gerenciavel`, `motivo`, `catalogo` and `tags`: never `caminho`, `alavanca`, `instrucoes`, nor a connector's `descricao` (it may have a secret in an argument).
R3. The tab shows the always-on total, the library (items and tokens), the active profile, the total/ceiling bar and the items table in the order of `contexto` (tokens, cost, id), with the CLI's state (enabled, disabled, library, always, pinned, other AI). Cost 0 only shows in "Mostrar tudo", except the library ones (`core/controller-cost-measurement.md` R15). An estimate carries `~` (R10 there); a catalog item not yet installed carries the catalog's estimated tokens, with `~`, and without the field shows `—`.
R4. Recommendations (up to 8) and `proposta` show as text, with the stash command and the restore command. There is no button that stashes a single item (see "Known failures").
R5. The ceiling is a field per tab. `tetoSalvar(ia, valor)` (with the key) writes `orcamento.<ia>` in `perfis.json` with an integer greater than 0; empty removes the key; any other value is rejected. The file's other keys stay as they were.

**Build and edit**
R6. The list carries, per profile: id, name, description, origin (`padrão`, `padrão alterado`, `seu`), how many items stay enabled and the `economia` in the tab's AI (`planoPerfil`, without writing) and the "ativo" mark in the AIs where it is active. `perfis()` (without the key) returns this, with `fixos` and the state per AI.
R7. Create: id matching `^[a-z0-9][a-z0-9-]{0,31}$`, suggested from the name, unique, and not one of the reserved words `fixar`, `soltar`, `exportar` and `importar`. Name of 1 to 40 letters, description of 1 to 280, up to 60 words and 20 categories of 1 to 24 characters with no space. Outside this the Save button stays disabled and `perfilSalvar` rejects.
R8. For each manageable item of the tab's AI, the editor shows what the profile does with it (enables or stashes, by the same `combina`) and three choices: "pelo perfil", "sempre ligado" (`nome` in `incluir`) and "sempre guardado" (`nome` in `excluir`). Choosing removes the name from the other list. A pinned item or a plugin with hooks shows "sempre ligado" and has no choice (`core/controller-profiles.md` R9).
R9. The preview comes from `perfilPlano(rascunho, ia)` (without the key, without writing): `ligar`, `guardar`, `fixos`, `economia`, `reiniciar` and the remaining total. Over the ceiling, the screen warns.
R10. `perfilSalvar(perfil)` (with the key) writes `perfis.<id>` in `perfis.json`: all fields of a profile of the user's own; of a default one, only the fields that differ from it (`core/controller-profiles.md` R4). It keeps `fixos`, `orcamento`, `ferramentas` and any other key, and `versao: 1`.
R11. `perfilApagar(id)` (with the key, after a modal): removes the entry. A user's own profile disappears; a changed default goes back to the default; an unchanged default is rejected. A profile active in some AI is rejected with `ativo`.
R12. `perfilFixar(nomes, on)` (with the key) runs the core's `fixar` and `soltar`, writing the item's `nome` (what `ehFixo` compares). The items list has the choice "sempre ligado (fixo)".
R13. A measured connector (`mcp-medidas.json`) shows the list of tools with tokens and a checkbox; unchecking writes the profile's `ferramentas.<conector>` (`per-tool-profile.md` R1). An unmeasured one shows "não medido" and `contexto --medir`: the window never starts a connector to measure it.
R14. With `perfis.json` present and unreadable (does not read as an object), `perfilSalvar`, `perfilApagar`, `perfilFixar` and `tetoSalvar` reject with the path in the error and the file stays the same, byte for byte.

**Apply and go back**
R15. "Aplicar" opens a modal with the AI, the five parts of `perfil <id> --explicar` (`guides-and-tips.md` R15 and R16, from the same core function), `economia` and the `reiniciar` warning. "Confirmar" is only enabled after the plan loads; cancel changes nothing. The modal shows `nome` and `descricao` as text.
R16. `perfilAplicar(id, ia, plano)` (with the key; `plano` is `{ ligar, guardar }` with the ids the modal showed) creates a `profile` job in the queue, with one `fn` step, and returns the `Job`. The step recomputes `planoPerfil`: if `ligar` or `guardar` differ from the confirmed ones (as sets), it ends in the error `plano mudou` and nothing changes. Otherwise it calls `aplicarPerfil`, writes to the log what it enabled, what it stashed and the savings, and the job ends `error` if any item failed. The queue runs one job at a time.
R17. "Voltar ao estado de antes" only applies with an active profile in the AI. The modal shows `restaurar(ia, { simular: true })`. `perfilRestaurar(ia, plano)` follows R16 with the `restore` job and calls `restaurar`. With no active profile it returns `null`, with no job.
R18. After the job the agent runs `rescan` and the screen reads `contexto()` and `perfis()` again.
R19. Without the key, `perfilSalvar`, `perfilApagar`, `perfilFixar`, `tetoSalvar`, `perfilAplicar` and `perfilRestaurar` answer 403 `confirmar` and nothing changes. Only the last two keep a pending request (source `link`, action `profile` or `restore`, with `ia`). The window handles the 403 as in `manager/window-confirmation.md` R17. Changes `manager/window-confirmation.md` R1, R3 and R12.

**Outside requests**
R20. `POST /api/pedido` also accepts `{ perfil: { id, ia } }` and `{ restaurar: { ia } }`, with `abrir` (default false). An id out of format, an unknown profile, an `ia` outside `IAS` (today `claude`, `cursor` and `codex`) or missing from the computer, and `restaurar` with no active profile give 400 `perfil` or `restaurar`. Response `{ ok: true, janela }`, with `janela` true if a window is connected. The request carries only id and AI: the plan comes from the core.
R21. With a window connected, the request becomes a pending request (source `app`) and the `request` event: the window goes to Perfis and opens the modal of R15 or R17. With no window and with `abrir`, the agent opens one and the request waits in it, like `open_in_app`. With no window and without `abrir`, nothing is kept. The request never changes the disk.
R22. Terminal: `perfil <nome>` and `perfil --restaurar` print the plan. With the agent running and a window connected, they send the request (without `abrir`), say "Confirme na janela" and exit with 0. With no agent, no window or with `--ia todas`, they ask `[s/N]` (the question is from `planned/advisor.md` R19): any other answer exits with 0 and the disk stays the same, and with no interactive terminal it exits with 1; yes applies in the process itself. `--simular` neither asks nor sends a request. There is no `--sim`. Changes `core/controller-profiles.md` R14 and R25.
R23. MCP: `ativar_perfil` and `restaurar_contexto` do not change the disk. With the agent installed they send the request with `abrir` and return the plan (`ligados`, `guardados`, `economia`), the terminal `comando` and `pedido: 'na-janela'`; with no agent they return only the plan and the `comando` (`advisor.md` R13 and `core/mcp-connector.md` R9, which apply until then). Changes `core/mcp-connector.md` R9.
R24. The new texts come in Portuguese and English. Demo mode has the screen with sample data and the same confirmations, with no agent.

## Files

- `apps/gerenciador/src/agente/perfis.ts` (new) — creates the core controller and implements `contexto`, `perfis`, `perfilPlano`, `perfilSalvar`, `perfilApagar`, `perfilFixar`, `tetoSalvar` and the job steps
- `apps/gerenciador/src/agente/rpc.ts:101` — `naJanela` and the new calls; `apps/gerenciador/src/agente/controller.ts:226` — `handleRequest` for `profile` and `restore`
- `apps/gerenciador/src/agente/servidor.ts:358` — `/api/pedido` with `perfil`, `restaurar`, `abrir` and `janela`; `apps/gerenciador/src/agente/inicio.ts:187` — `aoPedido`
- `apps/gerenciador/src/shared/api.ts:25` — `SaCalls`; `apps/gerenciador/src/shared/types.ts:157` — `JobKind`; `:286-288` — `RequestAction` and `PlanRequest` with `ia`
- `apps/gerenciador/src/interface/src/features/perfis/` (new) — `PerfisScreen`, tabs, editor, `PerfilModal`; `apps/gerenciador/src/interface/src/features/shell/views.ts:12` and `apps/gerenciador/src/interface/src/features/shell/Sidebar.tsx:11` — the screen and the menu item; `apps/gerenciador/src/interface/src/state/store.ts:26-30` — `View` and `Modal`; `apps/gerenciador/src/interface/src/state/request-actions.ts:66` — `openRequest`
- `apps/gerenciador/src/interface/src/api/demo/index.ts:134` — demo calls; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` and `apps/gerenciador/src/interface/src/i18n/en/base.ts` — texts
- `packages/core/src/node/controlador/controlador.ts:468` — `mudarFixos` and new writes of `perfis.json` (R5, R10, R14); `:205` — `planoPerfil` accepts a draft
- `packages/cli/src/commands/perfil.ts:63` — question and request (R22); `packages/cli/src/agente/abrir.ts:77` and `packages/cli/src/agente/processo.ts:94` — `pedirAoAgente` returns the body; `packages/cli/src/mcp/controlador.ts:56` — R23

## Tests

- **Read and write (R1 to R14):** `apps/gerenciador/tests/agente/perfis.test.ts` (new) — fake home (`packages/core/test/casa-falsa.ts`): `contexto` without the fields of R2 and with the same snapshot; `perfilPlano` does not write; `perfilSalvar` keeps only what differs from the default and keeps the other keys; delete in the three cases and with an active profile; broken `perfis.json` stays the same; pin and ceiling.
- **Apply and requests (R15 to R21):** the same file, with the real queue: `perfilAplicar` runs `aplicarPerfil`; an item that changed between the modal and the step gives `plano mudou` and the home stays the same; `perfilRestaurar` goes back to `antes`, with no profile it gives `null`. `apps/gerenciador/tests/agente/confirmacao.test.ts` (changes) — without the key, 403 and the same disk in the six calls; `/api/pedido` requests with and without a window, with and without `abrir`, and the 400s.
- **Screen (R1 to R4, R6 to R9, R15, R17, R19, R24):** `apps/gerenciador/tests/interface/perfis.test.tsx` (new) — tabs, `~` and `—`, item choice and preview, apply and go-back modals, 403 without "Na fila" ("Queued"), an outside request opens the modal, demo.
- **Terminal and MCP (R22, R23):** `packages/cli/test/perfil-janela.test.ts` (new) — fake agent: with a window, only the request; without, `[s/N]` and the same `fotografar` on "no"; `--simular`; `--sim` rejected. `packages/cli/test/controlador.test.ts` (changes) — `ativar_perfil` and `restaurar_contexto` do not change the home and carry `pedido` or `comando`.

## Known failures

- The manager does not use the controller: Installed does not show what the library stashed, and a skill stashed by a profile disappears from there (`apps/gerenciador/src/agente/controller.ts:102`; see `planned/manager-across-ais.md`).
- The two skill token counts differ: `apps/gerenciador/src/agente/scanner.ts:95` and `packages/core/src/controlador/tokens.ts:15`. The Perfis screen uses the core's; Installed, the other one.
- `perfil` applies without asking (`packages/cli/src/commands/perfil.ts:63`) and `--sim` is rejected by `checkFlags` (`packages/cli/src/args.ts:126`).
- `mudarFixos` reads an unreadable `perfis.json` as `{}` and rewrites the file with only `fixos` (`packages/core/src/node/controlador/controlador.ts:420`); `configPerfis` drops `orcamento` and `ferramentas` (`:98-101`).
- `/api/pedido` only accepts catalog ids and `chamarAgente` only returns `r.ok` (`apps/gerenciador/src/agente/servidor.ts:358`, `packages/cli/src/agente/processo.ts:104`).
- The catalog has no token cost for an item not installed (`planned/advisor.md`, "Known failures"); until it lands, the column shows `—`.
- suspected: the terminal and the agent write `manifesto.json` without a lock, and two `perfil` at the same time can lose the `antes` (`packages/core/src/node/controlador/biblioteca.ts:82`).
- Outside this spec: stash, restore, enable and remove a single item from the screen; measure a connector from the window (it runs a process); export and import a profile from the screen (`planned/shared-profiles.md`, no owning spec yet); confirm `copia enviar` and `trazer` in the window and the active profile in the backup (`planned/git-backup.md`; no owning spec yet, they would come in as a new request type in R20); cost of the open project and the `specialist.json` limit (the window has no project); `--ia todas` from the window; AIs beyond the three.
