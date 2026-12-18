# MCP connector

> Status: ready · Area: core

## What it does

`specialist-agent mcp` is an MCP server over stdio. The AI searches the catalog, checks the PC, builds the plan and sends the request to the manager. The context controller tools find and load stashed items.

## Rules

R1. Transport: JSON-RPC over stdin and stdout, one message per line. Only stdio; there is no remote (HTTP) server.
R2. Accepted protocols: `2025-06-18`, `2025-03-26`, `2024-11-05`. Any other request gets `2025-06-18`.
R3. Only the `tools` capability. Methods: `initialize`, `ping`, `tools/list`, `tools/call`. Any other method: error `-32601`. An unknown tool in `tools/call`, or a name the tools object only inherits (`constructor`, `__proto__`), gets error `-32602` `Unknown tool: <name>`.
R4. A line that is not JSON: error `-32700`. JSON that is not an object: error `-32600`. Both go out with `id: null`. The connector does not crash.
R5. A tool that throws returns the text `Error: ...` with `isError: true`. A tool that returns `{ error }` without throwing goes out with `isError: true` and the JSON as text.

| Tool | Parameters | Returns |
| --- | --- | --- |
| `search_catalog` | `query`*, `kind`, `limit` (clamped between 1 and 30, default 10) | `total` (every match, not only the page), `items[]` (id, name, kind, summary, stars, official, security, securityLabel, worksIn, advancedUse), `tip` |
| `get_item` | `id`* | card, securityLabelNote, repo, whatItDoes, howToUse, note, advancedWarning, advancedPacks, level, runsOnThisPC, license, lastChange, securityCheck, packs, tools (an MCP connector's listed tools or `null`, `core/connector-tools.md` R5) |
| `list_packs` | `theme` | `themes`, `packs[]` with items and advanced-use warnings |
| `check_pc` | none | system, graphicsCard, graphicsMemoryGB, ramGB, appsThatUseGPU, runsWell, atTheLimit, wontRun, unknown |
| `install_plan` | `ids[]`* (no limit on the server) | system, `advancedUse`, folder, `unknown`, prerequisites, items with steps, `howToInstall` |
| `open_in_app` | `ids[]`* (at most 200 after expanding the packs; past that, `error` and nothing is sent) | `sent`, `reason`, `ids`, `unknown`, `message` |
| `find_skills` | `task`*, `limit` (clamped between 1 and 10, default 5) | `items[]` (id, name, kind, summary), `profile`, `tip`; unknown client: `items: []`, `profile: null` and `notice` |
| `load_skill` | `id`* | `id`, `name`, `kind`, `instructions` (above 60000 characters, cut with `\n[...]`); for a skill, `folder` and up to 40 `files`; for a subagent, `note`. For MCP or plugin: `enabled`, `parts` (only if there are any), `howToEnable` (`null` if it is not stashed) |
| `activate_profile` | `name`* | `profile`, `enabled[]`, `stored` (number), `savings`, `restart`, `command`, `notice`; nothing changes on disk |

R6. `ids` is read as in the terminal (`resolveTargets`, `targets-and-dependencies.md`): item id, `pack:<id>`, `combo:<id>`, `pacote:<id>`, a bare pack id and an `SA-` code; an empty or null target is skipped. A single text counts as a list of one. `unknown` brings `{ target, kind, fromCode }`.
R7. `install_plan` runs nothing: it only checks which commands and prerequisites exist on this computer (`where` on Windows, `command -v` elsewhere), as the terminal does, so `found` is `true` or `false` and a `brew` line on Linux is a step when `brew` exists. `open_in_app` only sends the request: the user confirms in the window.
R8. `open_in_app` starts the installed agent if it is stopped. `reason` says what happened, with one `message` each: `sent`; `not-installed` (no agent on this computer: how to install); `not-started` (installed, but it did not start); `refused` (the agent answered with an error; it is not started again). `sent` is `true` only for `sent`. More than 200 ids after expanding the packs (the agent's limit for `/api/request`) is an `error` before anything is sent. An agent older than the English API paths gets the request on its old path (`cli-open-and-agent.md` R27).
R9. `activate_profile` never changes the disk. It simulates the profile in the client's AI, like `profile <name> --dry-run`, and returns what it would enable and stash, with the `command` `specialist-agent profile <name>`, which the user runs in the terminal. There is no `confirmed`: the AI does not confirm on the user's behalf (see `controller-profiles.md`, R25).
R10. `--compact`: short descriptions, schemas without parameter descriptions, a JSON response without spaces and without empty fields, `tip` and `securityCheck`.
R11. Language: Portuguese applies when the first set of `LC_ALL`, `LC_MESSAGES` and `LANG` (the POSIX order) starts with `pt`, with a `pt` locale or with a Brazil time zone; otherwise English. The choice is made once, when the tools are created. It only changes the catalog texts (name, summary, what it does, how to use, note, pitch, goal and advanced-use warnings). `tip`, `message`, `mustShowUser`, `howToInstall`, `notice`, `restart` and the tool errors always come out in English. What comes from the `specialist-context` library (the errors of `load_skill` and `activate_profile`, `note` and `howToEnable`) follows `SPECIALIST_LANG`, which the connector sets to `pt` when it is not set: Portuguese, unless the user chose `en`. Those texts name the tools by the names the connector lists (`find_skills`, `load_skill`, `activate_profile`).
R12. The target AI comes only from `clientInfo.name` in `initialize`: containing `claude-code` means Claude Code; containing `cursor` means Cursor; containing `codex` means Codex. Without `initialize`, or with another name, the client is unknown and no AI is read or changed: `find_skills` returns `items: []` and `notice` with the list of supported clients (in compact mode the empty list is pruned and only `notice` comes out); `load_skill` and `activate_profile` return `error` with the list. The AI applies to the whole process: a new `initialize` changes the AI of the following calls.
R13. A message without `id` never gets a response, not even an error. `notifications/initialized` and `notifications/cancelled` are accepted silently.
R14. The server does not validate the `inputSchema`: `minItems`, `maxItems`, `minimum`, `maximum` and `required` only inform the AI. The only limits the code applies are the ones in the table.
R15. `search_catalog` also searches the item's English texts (name, summary and what it does).
R16. The hardware is detected once per process, on the first call of `get_item`, `check_pc` or `install_plan`, and kept.
R17. The warnings of `install_plan` join the advanced-use packs asked for by name and the advanced-use packs that contain items of the plan.
R18. The controller tools are served by the `specialist-context` library's controller with the manager's router and connector (`controller-adapters.md` R2). Their names, parameters and reply keys are the library's own: `load_skill` returns the library's reply as it is, and `kind` uses the library's words (`skill`, `agent`, `command`, `plugin`, `mcp`), while the ids keep their segments (`claude:agent:<name>`).
R19. Hidden compatibility with 3.2.0 (`docs/specs/planned/english-names.md`, P2). `packages/cli/src/mcp/legacy-tools.ts` is the only source file that names the 3.2.0 tools: `achar_skills` (`tarefa`, `limite`), `carregar_skill` (`id`) and `ativar_perfil` (`nome`). A call to an old name always works: its old parameters are read as the English ones (an English one that also came wins) and the reply is the English tool's. `tools/list` shows the old names only while a router that names them is visible to the client's AI (the router files `controller-router-and-suggestion.md` R5 lists, read only, an unreadable file does not count), after the English tools, each with the description `Same as <tool>.` and the old parameter names: a client lets the AI call only listed tools. Since `planned/english-names.md` R26 the router files have the English name and name the English tools, so in practice `tools/list` no longer shows the old names. Nobody else pays for them in the context. The manager never rewrites or removes an old router (`controller-router-and-suggestion.md` R9).
R20. Every card carries `securityLabel`, the label the core computes next to the seal (`securityLabel`, `planned/security-phase-2.md` R13): `blocked`, `risk`, `not-analyzed`, `pinned` or `analyzed`, and `null` without an analysis. `get_item` adds `securityLabelNote`, what the label means in the connector's language (`SECURITY_LABEL_NOTES`), without the words safe, secure, seguro or segura (R15 of the same spec); the compact answer keeps both.
R21. The connector never offers a blocked item (`isBlockedItem`, `core/install-plan.md` R27). `install_plan` returns it skipped with no steps, lists it in `blocked`, also when an asked item pulls it in as a dependency (`mustShowUser` and each id with curation's note in the connector's language; `null` with none) and leaves it out of `howToInstall`. `open_in_app` sends only the other ids and returns `blocked`; with only blocked ids it sends nothing and returns an `error`.

## Files

- `packages/cli/src/mcp/server.ts:32` — `handleMessage`; `:67` — `runMcp`, reading of the lines, the process AI and the old router check (R19)
- `packages/cli/src/mcp/tools.ts:32` — `mcpLang`; `:55` — `SECURITY_LABEL_NOTES` and `:73` — `itemCard`, the label (R20); `:108` — `TOOLS`, list of tools; `:160` — `toolList`; `:215` — `askManager`, the `reason` of `open_in_app` (R8); `:247` — `createTools`, with the old names (R19)
- `packages/cli/src/mcp/context-tools.ts:9` — `CONTEXT_TOOLS`, list of the controller tools; `:37` — `contextTools`; `:58` — `activate_profile` (R9, R11, R18)
- `packages/cli/src/mcp/legacy-tools.ts:21` — `LEGACY_TOOLS`; `:30` — `currentArgs`; `:41` — `legacyToolList`; `:68` — `legacyRouterVisible` (R19)
- `packages/cli/src/context-controller.ts:58` — `MCP_CLIENTS`, supported clients; `:64` — `aiOfClient` (R12)
- In the library: `find` and `load` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L592)
- `packages/cli/src/mcp/tools.ts:321` — the blocked items of `install_plan`; `:348` — those of `open_in_app` (R21)

## Tests

- `packages/cli/test/cli.test.ts` — "MCP connector": initialize, notification, unknown method, search, plan, request and warnings; `mcpLang` order (R11), `total` of every match, `found` and the `brew` step from the checks of the computer (R7), each `reason` of `open_in_app` and the 200-id limit (R8); `get_item` with a connector's tools in each language; `:273` `askManager` with a fake agent: running and accepting, running and refusing (not started again), no state and no loader, started but not up, started and accepting or refusing (R8); the core's label on every card, its note in `get_item` in both languages, kept by the compact answer and never citing what it drops (R20)
- `packages/cli/test/controller.test.ts` — `:45` the client name becomes the AI or `null`; `:60` compact mode; `:91` unknown client, AI change through `initialize`, find, load (the subagent `note`, `enabled`, `parts` and `howToEnable` of a stored server, the unknown id) and `activate_profile` without changing the fake home, with no 3.2.0 tool name and no library name in the replies (R9, R11, R12, R18)
- `packages/cli/test/legacy-tools.test.ts` — the exact 3.2.0 table, old parameters, a call to an old name equal to the English one, `tools/list` with and without an old router in a temporary home (Claude Code, Cursor and Codex folders, Cursor's project rule, an unreadable file), inherited names refused, and no other source file naming the old tools (R3, R19)
- `packages/cli/test/flags-and-errors.test.ts` — `ids` with `pacote:`, empty and null, `unknown` with `kind` and `fromCode` (R6)
- `-32700` and `-32600` have no test.
- `packages/cli/test/cli.test.ts` — R21: `install_plan` skips and names a blocked item, also as a dependency, `open_in_app` sends only the rest and refuses only blocked ids

## Known failures

- The `command` of `activate_profile` comes out without `--ai` (`packages/cli/src/mcp/context-tools.ts:71`). In the terminal, without `--ai`, the profile applies to Claude Code when it exists (`packages/cli/src/commands/profile.ts:34`): for a Cursor or Codex client, the preview is of one AI and the command changes another.
- The response mixes languages: catalog texts in Portuguese with tips and errors in English, and the library's texts in Portuguese by default (`packages/cli/src/mcp/tools.ts:233`, `packages/cli/src/mcp/context-tools.ts:56`).
- With the library's automatic mode turned on (by its own `specialist-context auto on`, which writes the shared `controller.json`), `howToEnable` of a stored item also offers `activate_profile`, which in the manager still only simulates.
- The Claude Code plugin pins the connector at 3.2.0 (`plugins/specialist-agent/bin/conector.mjs`): with a router written by a newer version, a client served by that pinned connector sees `find_skills` in the router and has only the 3.2.0 tools. It lasts until the plugin's pin moves to a version with the English names.
