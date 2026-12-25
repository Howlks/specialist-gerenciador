# MCP connector

> Status: ready · Area: core

## What it does

`specialist-agent mcp` is an MCP server over stdio. The AI searches the catalog, checks the PC, builds the plan and sends the request to the manager. The context controller tools find and load stashed items.

## Rules

R1. Transport: JSON-RPC over stdin and stdout, one message per line. This one is only stdio; the one by address is `core/hosted-connector.md`.
R2. Accepted protocols: `2025-06-18`, `2025-03-26`, `2024-11-05`. Any other request gets `2025-06-18`.
R3. Only the `tools` capability. Methods: `initialize`, `ping`, `tools/list`, `tools/call`. Any other method: error `-32601`. An unknown tool in `tools/call`, or a name the tools object only inherits (`constructor`, `__proto__`), gets error `-32602` `Unknown tool: <name>`.
R4. A line that is not JSON: error `-32700`. JSON that is not an object: error `-32600`. Both go out with `id: null`. The connector does not crash.
R5. A tool that throws returns the text `Error: ...` with `isError: true`. A tool that returns `{ error }` without throwing goes out with `isError: true` and the JSON as text.

| Tool | Parameters | Returns |
| --- | --- | --- |
| `search_catalog` | `query`* (the user's own words, in Portuguese or English), `kind`, `limit` (clamped between 1 and 30, default 6) | `total` (every match, not only the page), `packs[]` (at most 3: id, `target`, name, goal, items, advancedUse), `items[]` (id, name, kind, summary, stars, official, security, securityLabel, worksIn, advancedUse), `notInCatalog` (only with words nothing answers), `hiddenByPolicy` (how many the team policy left out, `team-policy.md` R16), `tip`; nothing found: empty lists and `message` |
| `get_item` | `id`* | card, securityLabelNote, repo, whatItDoes, howToUse, note, advancedWarning, advancedPacks, `guide` (`item-guide.md` R16), level, runsOnThisPC, license, lastChange, securityCheck, packs, tools (an MCP connector's listed tools or `null`, `core/connector-tools.md` R5) |
| `list_packs` | `theme` | `themes`, `packs[]` with items and advanced-use warnings |
| `check_pc` | none | system, graphicsCard, graphicsMemoryGB, ramGB, appsThatUseGPU, runsWell, atTheLimit, wontRun, unknown |
| `install_plan` | `ids[]`* (no limit on the server) | system, `ai`, `advancedUse`, folder, `unknown`, prerequisites, items with steps and `guide` (`item-guide.md` R17), `howItWorks`, `neverChecked`, `howToInstall` |
| `open_in_app` | `ids[]`* (at most 200 after expanding the packs; past that, `error` and nothing is sent) | `sent`, `reason`, `ids`, `unknown`, `message` |
| `find_skills` | `task`*, `limit` (clamped between 1 and 10, default 5) | `items[]` (id, name, kind, summary), `profile`, `tip`; unknown client: `items: []`, `profile: null` and `notice` |
| `load_skill` | `id`* | `id`, `name`, `kind`, `instructions` (above 60000 characters, cut with `\n[...]`); for a skill, `folder` and up to 40 `files`; for a subagent, `note`. For MCP or plugin: `enabled`, `parts` (only if there are any), `howToEnable` (`null` if it is not stashed) |
| `activate_profile` | `name`* | `profile`, `enabled[]`, `stored` (number), `savings`, `filtered[]`, `unfiltered[]` (`core/per-tool-profile.md` R17), `restart`, `openSessions` (only when the change costs them their cache), `command`, `notice`; nothing changes on disk |
| `restore_profile` | none | `active`, and with a profile active the same as `activate_profile`; nothing changes on disk |
| `recommend` | `task` (without it, the open project) | `profile`, `tokensNow`, `turnOn`, `stash`, `install[]`, `notice` (`advisor.md`); nothing changes on disk |
| `context_status` | none | what loads in every conversation, the ceiling and what to stash to fit (`context-budget.md` R2); nothing changes on disk |

R6. `ids` is read as in the terminal (`resolveTargets`, `targets-and-dependencies.md`): item id, `pack:<id>`, `combo:<id>`, `pacote:<id>`, a bare pack id and an `SA-` code; an empty or null target is skipped. A single text counts as a list of one. `unknown` brings `{ target, kind, fromCode }`.
R7. `install_plan` runs nothing: it only checks which commands and prerequisites exist on this computer (`where` on Windows, `command -v` elsewhere), as the terminal does, so `found` is `true` or `false` and a `brew` line on Linux is a step when `brew` exists. The plan is for the AI that called (Claude Code while it is unknown); for another AI, `howToInstall` is the terminal line with `--ai <id>` and only the items that AI takes. `open_in_app` only sends the request: the user confirms in the window. The team policy applies to both (`team-policy.md` R10), and private catalog items only show when the person asked for it, never sent by `open_in_app` (`private-catalog.md` R15, R16).
R8. `open_in_app` starts the installed agent if it is stopped. `reason` says what happened, with one `message` each: `sent`; `not-installed` (no agent on this computer: how to install); `not-started` (installed, but it did not start); `refused` (the agent answered with an error; it is not started again). `sent` is `true` only for `sent`. More than 200 ids after expanding the packs (the agent's limit for `/api/request`) is an `error` before anything is sent. An agent older than the English API paths gets the request on its old path (`cli-open-and-agent.md` R27).
R9. `activate_profile` never changes the disk. It simulates the profile in the client's AI, like `profile <name> --dry-run`, and returns what it would enable and stash, with the `command` `specialist-agent profile <name> --ai <ai>`, for the same AI it simulated, which the user runs in the terminal. There is no `confirmed`: the AI does not confirm on the user's behalf (see `controller-profiles.md` R8). `restore_profile` does the same for `profile --restore`. Neither sends the request to the window (`profile-requests.md` R4).
R10. `--compact`: short descriptions, schemas without parameter descriptions or number and list limits (R14), a JSON response without spaces and without empty fields, `tip` and `securityCheck`. It keeps `guide` (`item-guide.md` R18).
R11. Language: the terminal's rule (`cli-commands.md` R22, `langOf`). The choice is made once, when the tools are created. It changes the catalog texts (name, summary, what it does, how to use, note, pitch, goal, themes and advanced-use warnings), the verdicts, the guide and the steps and reasons of `install_plan` (`item-guide.md` R17). `tip`, `message`, `mustShowUser`, `howToInstall`, `notice`, `restart` and the tool errors always come out in English. What comes from the `specialist-context` library (the errors of `load_skill` and `activate_profile`, `note` and `howToEnable`) follows `SPECIALIST_LANG`, which the connector sets to the same language when it is not set. Those texts name the tools by the names the connector lists (`find_skills`, `load_skill`, `activate_profile`).
R12. The target AI comes only from `clientInfo.name` in `initialize`: containing `claude-code` means Claude Code; containing `cursor` means Cursor; containing `codex` means Codex; then the names of the other AIs, in the library's `CLIENT_NAMES` (`more-ais-and-manifest.md` R16). Without `initialize`, or with another name, the client is unknown and no AI is read or changed: `find_skills` returns `items: []` and `notice` with the list of supported clients (in compact mode the empty list is pruned and only `notice` comes out); `load_skill`, `activate_profile`, `restore_profile`, `recommend` and `context_status` return `error` with the list. The AI applies to the whole process: a new `initialize` changes the AI of the following calls.
R13. A message without `id` never gets a response, not even an error. `notifications/initialized` and `notifications/cancelled` are accepted silently.
R14. The server does not validate the `inputSchema`: `minItems`, `maxItems`, `minimum`, `maximum` and `required` only inform the AI. The only limits the code applies are the ones in the table.
R15. `search_catalog` reads both languages of every text, whatever the connector's language (R22).
R16. The hardware is detected once per process, on the first call of `get_item`, `check_pc` or `install_plan`, and kept.
R17. The warnings of `install_plan` join the advanced-use packs asked for by name and the advanced-use packs that contain items of the plan.
R18. The controller tools are served by the `specialist-context` library's controller with the manager's router and connector (`controller-adapters.md` R2). Their names, parameters and reply keys are the library's own: `load_skill` returns the library's reply as it is, and `kind` uses the library's words (`skill`, `agent`, `command`, `plugin`, `mcp`), while the ids keep their segments (`claude:agent:<name>`).
R19. No compatibility with 3.2.0 (`docs/specs/planned/english-names.md` R28): the 3.2.0 tools `achar_skills`, `carregar_skill` and `ativar_perfil` are unknown tools (R3), and `tools/list` shows only the English ones. A router that 3.2.0 wrote still names them, so an AI that follows it gets `Unknown tool` (`controller-router-and-suggestion.md` R9).
R20. Every card carries `securityLabel`, the label the core computes next to the seal (`securityLabel`, `planned/security-phase-2.md` R13): `blocked`, `risk`, `not-analyzed`, `pinned` or `analyzed`, and `null` without an analysis. `get_item` adds `securityLabelNote`, what the label means in the connector's language (`SECURITY_LABEL_NOTES`), without the words safe, secure, seguro or segura (R15 of the same spec); the compact answer keeps both.
R21. The connector never offers a blocked item (`isBlockedItem`, `core/install-plan.md` R27). `install_plan` returns it skipped with no steps, lists it in `blocked`, also when an asked item pulls it in as a dependency (`mustShowUser` and each id with curation's note in the connector's language; `null` with none) and leaves it out of `howToInstall`. `open_in_app` sends only the other ids and returns `blocked`; with only blocked ids it sends nothing and returns an `error`.
R22. `search_catalog` takes a whole request ("I want to make videos with AI"), not only keywords. `searchRequest` in core drops the words that only ask (want, need, help), weighs each other word by how rare it is in the catalog, and scores packs and items by the share of the request they answer: name first, then summary, tags and the rest; a synonym counts less than the word, and a typo only when nothing else matches. Packs come first and pull their own items up; results far below the best one are left out, and blocked items come last. With a team policy, only what it allows may answer, and the words keep the weight they have in the whole catalog. A word no entry answers goes to `notInCatalog`, and a request with no result says so in `message`, telling the AI not to present other items as a match.
R23. The tool list goes into every conversation, so it has a ceiling: 1,375 tokens in full and 610 in compact mode, the one the manager installs (the JSON of `tools/list`, 4 characters per token). `restore_profile` and `context_status` took it from 10 tools (1,372 and 610) to 12 (1,582 and 718); shorter descriptions brought the 12 back to 1,367 and 610. A new tool pays for itself with shorter texts, and a description keeps when to call the tool, that it changes nothing, and what the user must read or agree to first.

## Files

- `packages/cli/src/mcp/server.ts:27` — `handleMessage`; `:62` — `runMcp`, reading of the lines and the process AI
- `packages/cli/src/mcp/tools.ts:40` — `TOOLS`, list of tools; `:78` — `toolList`; `:130` — `askManager`, the `reason` of `open_in_app` (R8); `:195` — `createTools`
- `packages/core/src/mcp-catalog.ts:21` — `SECURITY_LABEL_NOTES` and `:29` — `itemCard`, the label (R20); `:117` — `catalogTools`, the three tools the hosted connector shares
- `packages/cli/src/mcp/context-tools.ts:13` — `CONTEXT_TOOLS`, list of the controller tools; `:51` — `contextTools`; `:97` — `activate_profile` (R9, R11, R18)
- `packages/cli/src/context-controller.ts:54` — `MCP_CLIENTS`, supported clients; `:60` — `aiOfClient` (R12)
- In the library: `find` and `load` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L592)
- `packages/core/src/request-search.ts` — `searchRequest` (R22)
- `packages/cli/src/mcp/tools.ts:194` — the blocked items of `install_plan`; `:222` — those of `open_in_app` (R21)

## Tests

- `packages/cli/test/cli.test.ts` — "MCP connector": initialize, notification, unknown method, search, plan, request and warnings; `langOf` order (R11), `total` of every match, `found` and the `brew` step from the checks of the computer (R7), each `reason` of `open_in_app` and the 200-id limit (R8); `get_item` with a connector's tools in each language; `:273` `askManager` with a fake agent: running and accepting, running and refusing (not started again), no state and no loader, started but not up, started and accepting or refusing (R8); the core's label on every card, its note in `get_item` in both languages, kept by the compact answer and never citing what it drops (R20)
- `packages/cli/test/controller.test.ts` — `:45` the client name becomes the AI or `null`; `:60` compact mode; `:141` a 3.2.0 tool name and an inherited name are unknown (R3, R19); `:91` unknown client, AI change through `initialize`, find, load (the subagent `note`, `enabled`, `parts` and `howToEnable` of a stored server, the unknown id) and `activate_profile` without changing the fake home, with no 3.2.0 tool name and no library name in the replies (R9, R11, R12, R18)
- `packages/cli/test/flags-and-errors.test.ts` — `ids` with `pacote:`, empty and null, `unknown` with `kind` and `fromCode` (R6)
- `-32700` and `-32600` have no test.
- `packages/cli/test/cli.test.ts` — R21: `install_plan` skips and names a blocked item, also as a dependency, `open_in_app` sends only the rest and refuses only blocked ids
- `tests/test-connector-requests.mjs` — R22 through the real tool and the built catalog: the four scenarios of the home page in both languages, a table of 26 other requests, relevance, unknown requests, a partial answer and `kind`

## Known failures

- For a Portuguese user the answer mixes languages: the catalog texts in Portuguese, with the tips and errors for the AI in English.
- With the library's automatic mode turned on (by its own `specialist-context auto on`, which writes the shared `controller.json`), `howToEnable` of a stored item also offers `activate_profile`, which in the manager still only simulates.
- The Claude Code plugin pins the connector at 3.2.0 (`plugins/specialist-agent/bin/conector.mjs`): with a router written by a newer version, a client served by that pinned connector sees `find_skills` in the router and has only the 3.2.0 tools. It lasts until the plugin's pin moves to a version with the English names.
