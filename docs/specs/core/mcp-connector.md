# MCP connector

> Status: ready · Area: core

## What it does

`specialist-agent mcp` is an MCP server over stdio. The AI searches the catalog, checks the PC, builds the plan and sends the request to the manager. The context controller tools find and load stashed items.

## Rules

R1. Transport: JSON-RPC over stdin and stdout, one message per line. Only stdio; there is no remote (HTTP) server.
R2. Accepted protocols: `2025-06-18`, `2025-03-26`, `2024-11-05`. Any other request gets `2025-06-18`.
R3. Only the `tools` capability. Methods: `initialize`, `ping`, `tools/list`, `tools/call`. Any other method: error `-32601`. An unknown tool in `tools/call`: error `-32602` `Unknown tool: <nome>`.
R4. A line that is not JSON: error `-32700`. JSON that is not an object: error `-32600`. Both go out with `id: null`. The connector does not crash.
R5. A tool that throws returns the text `Error: ...` with `isError: true`. A tool that returns `{ error }` without throwing goes out with `isError: true` and the JSON as text.

| Tool | Parameters | Returns |
| --- | --- | --- |
| `search_catalog` | `query`*, `kind`, `limit` (clamped between 1 and 30, default 10) | `total` (every match, not only the page), `items[]` (id, name, kind, summary, stars, official, security, worksIn, advancedUse), `tip` |
| `get_item` | `id`* | card, repo, whatItDoes, howToUse, note, advancedWarning, advancedPacks, level, runsOnThisPC, license, lastChange, securityCheck, packs |
| `list_packs` | `theme` | `themes`, `packs[]` with items and advanced-use warnings |
| `check_pc` | none | system, graphicsCard, graphicsMemoryGB, ramGB, appsThatUseGPU, runsWell, atTheLimit, wontRun, unknown |
| `install_plan` | `ids[]`* (no limit on the server) | system, `advancedUse`, folder, `unknown`, prerequisites, items with steps, `howToInstall` |
| `open_in_app` | `ids[]`* (at most 200 after expanding the packs; past that, `error` and nothing is sent) | `sent`, `reason`, `ids`, `unknown`, `message` |
| `achar_skills` | `tarefa`*, `limite` (clamped between 1 and 10, default 5) | `itens[]`, `perfil`, `dica`; unknown client: `itens: []`, `perfil: null` and `aviso` |
| `carregar_skill` | `id`* | instructions (above 60000 characters, cut with `\n[...]`); for a skill, folder and up to 40 files; for a subagent, `nota`. For MCP or plugin: `ligado`, `partes` (only if there are any), `comoLigar` (`null` if it is not stashed) |
| `ativar_perfil` | `nome`* | `perfil`, `ligados[]`, `guardados` (number), `economia`, `reiniciar`, `comando`, `aviso`; nothing changes on disk |

R6. `ids` is read as in the terminal (`resolveTargets`, `targets-and-dependencies.md`): item id, `pack:<id>`, `combo:<id>`, `pacote:<id>`, a bare pack id and an `SA-` code; an empty or null target is skipped. A single text counts as a list of one. `unknown` brings `{ target, kind, fromCode }`.
R7. `install_plan` runs nothing: it only checks which commands and prerequisites exist on this computer (`where` on Windows, `command -v` elsewhere), as the terminal does, so `found` is `true` or `false` and a `brew` line on Linux is a step when `brew` exists. `open_in_app` only sends the request: the user confirms in the window.
R8. `open_in_app` starts the installed agent if it is stopped. `reason` says what happened, with one `message` each: `sent`; `not-installed` (no agent on this computer: how to install); `not-started` (installed, but it did not start); `refused` (the agent answered with an error; it is not started again). `sent` is `true` only for `sent`. More than 200 ids after expanding the packs (the agent's limit for `/api/pedido`) is an `error` before anything is sent.
R9. `ativar_perfil` never changes the disk. It simulates the profile in the client's AI, like `profile <nome> --dry-run`, and returns what it would enable and stash, with the `comando` `specialist-agent profile <nome>`, which the user runs in the terminal. There is no `confirmado`: the AI does not confirm on the user's behalf (see `controller-profiles.md`, R25).
R10. `--compact`: short descriptions, schemas without parameter descriptions, a JSON response without spaces and without empty fields, `tip`, `dica` and `securityCheck`.
R11. Language: Portuguese applies when the first set of `LC_ALL`, `LC_MESSAGES` and `LANG` (the POSIX order) starts with `pt`, with a `pt` locale or with a Brazil time zone; otherwise English. The choice is made once, when the tools are created. It only changes the catalog texts (name, summary, what it does, how to use, note, pitch, goal and advanced-use warnings). `tip`, `message`, `mustShowUser`, `howToInstall`, `dica`, `aviso`, `reiniciar` and the tool errors always come out in English. What comes from the `specialist-context` library (the errors of `carregar_skill` and `ativar_perfil`, `nota` and `comoLigar`) follows `SPECIALIST_LANG`, which the connector sets to `pt` when it is not set: Portuguese, unless the user chose `en`. Those texts name the tools by the manager's names (`achar_skills`, `carregar_skill`, `ativar_perfil`).
R12. The target AI comes only from `clientInfo.name` in `initialize`: containing `claude-code` means Claude Code; containing `cursor` means Cursor; containing `codex` means Codex. Without `initialize`, or with another name, the client is unknown and no AI is read or changed: `achar_skills` returns `itens: []` and `aviso` with the list of supported clients (in compact mode the empty list is pruned and only `aviso` comes out); `carregar_skill` and `ativar_perfil` return `error` with the list. The AI applies to the whole process: a new `initialize` changes the AI of the following calls.
R13. A message without `id` never gets a response, not even an error. `notifications/initialized` and `notifications/cancelled` are accepted silently.
R14. The server does not validate the `inputSchema`: `minItems`, `maxItems`, `minimum`, `maximum` and `required` only inform the AI. The only limits the code applies are the ones in the table.
R15. `search_catalog` also searches the item's English texts (name, summary and what it does).
R16. The hardware is detected once per process, on the first call of `get_item`, `check_pc` or `install_plan`, and kept.
R17. The warnings of `install_plan` join the advanced-use packs asked for by name and the advanced-use packs that contain items of the plan.
R18. The controller tools are served by the `specialist-context` library's controller with the manager's router and connector (`controller-adapters.md` R2). Their parameters and reply keys stay the ones of 3.2.0, in Portuguese (`tarefa`, `limite`, `itens`, `nome`, `tipo`, `resumo`, `instrucoes`, `pasta`, `arquivos`, `ligado`, `partes`, `comoLigar`), and `tipo` uses the words of the ids (`agente`, `comando`, `regra`, `instrucoes`).

## Files

- `packages/cli/src/mcp/server.ts:27` — `handleMessage`; `:62` — `runMcp`, reading of the lines and the process AI
- `packages/cli/src/mcp/tools.ts:28` — `mcpLang`; `:77` — list of tools; `:148` — `expandIds`; `:179` — `askManager`, the `reason` of `open_in_app` (R8); `:211` — `createTools`
- `packages/cli/src/mcp/context-tools.ts:9` — `CONTEXT_TOOLS`, list of the controller tools; `:58` — `contextTools`; `:45` — `loadReply`; `:78` — `ativar_perfil` (R9, R11, R18)
- `packages/cli/src/context-controller.ts:32` — `MCP_CLIENTS`, supported clients; `:38` — `aiOfClient` (R12)
- In the library: `find` and `load` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v1.0.0/src/core/node/controller/controller.ts#L592)

## Tests

- `packages/cli/test/cli.test.ts` — "MCP connector": initialize, notification, unknown method, search, plan, request and warnings; `mcpLang` order (R11), `total` of every match, `found` and the `brew` step from the checks of the computer (R7), each `reason` of `open_in_app` and the 200-id limit (R8); `:273` `askManager` with a fake agent: running and accepting, running and refusing (not started again), no state and no loader, started but not up, started and accepting or refusing (R8)
- `packages/cli/test/controller.test.ts` — `:45` the client name becomes the AI or `null`; `:60` compact mode; `:91` unknown client, AI change through `initialize`, find, load (the subagent `nota`, `ligado`, `partes` and `comoLigar` of a stored server, the unknown id) and `ativar_perfil` without changing the fake home, with no library name in the replies (R9, R11, R12, R18)
- `packages/cli/test/flags-and-errors.test.ts` — `ids` with `pacote:`, empty and null, `unknown` with `kind` and `fromCode` (R6)
- `-32602`, `-32700` and `-32600` have no test.

## Known failures

- The `comando` of `ativar_perfil` comes out without `--ai` (`packages/cli/src/mcp/context-tools.ts:91`). In the terminal, without `--ai`, the profile applies to Claude Code when it exists (`packages/cli/src/commands/profile.ts:34`): for a Cursor or Codex client, the preview is of one AI and the command changes another.
- The response mixes languages: catalog texts in Portuguese with tips and errors in English, and the library's texts in Portuguese by default (`packages/cli/src/mcp/tools.ts:233`, `packages/cli/src/mcp/context-tools.ts:46`).
- With the library's automatic mode turned on (by its own `specialist-context auto on`, which writes the shared `controlador.json`), `comoLigar` of a stored item also offers `ativar_perfil`, which in the manager still only simulates.

