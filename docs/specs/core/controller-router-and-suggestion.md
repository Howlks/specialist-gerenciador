# Controller: router and suggestion by task

> Status: partial · Area: core

## What it does

The router is a small skill that stays in the context and tells the AI to ask the connector only for what the task needs. `find_skills` ranks the stored items, `load_skill` delivers the instructions on demand and `activate_profile` shows what the profile of an area would turn on. The manager keeps its own router and connector; the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `2.1.0`) creates and removes them and does the ranking.

## Rules

R1. The router is called `specialist-roteador`. Its description, in English, is the only part always in the context. Its text is the one 3.2.0 wrote, with the English tool names in place of the 3.2.0 ones (R9).
R2. The body says: `find_skills` with the task; `load_skill` with the id; `activate_profile` when the task needs several items of one area, with the warning that it changes nothing and returns the command for the user to run in the terminal.
R3. The `specialist-agent` connector is registered as `npx -y specialist-agent mcp --compact`: in `~/.claude.json` (with `type: "stdio"`), in Cursor's `mcp.json` and in Codex's `mcp_servers.specialist-agent` table. On Windows (`os: 'win'`), the three AIs get `command` `cmd` and `args` `["/c", "npx", "-y", "specialist-agent", "mcp", "--compact"]`. It is not registered when the entry already exists (in Codex, also as an inline table or with dotted keys), nor in Claude Code when the `specialist-agent` plugin is on where Claude Code loads it: in the user's scope or this project's, and not `false` in the user's or the project's `enabledPlugins`.
R4. When the router and the connector come and go is the library's rule ([Controller, "Router and MCP connector"](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#router-and-mcp-connector)): created after a change that leaves something of that AI stored, removed when its library empties with no active profile and only if the content is still the one created; on Windows a plain `npx` entry that was created becomes `cmd /c npx`. When an AI's router goes, Cursor, which relied on it and still has something stored, gets its own.
R5. The router is not created if one is already visible: in Claude Code, in `~/.claude/skills`; in Codex, in `~/.agents/skills` or `~/.codex/skills`; in Cursor, in its own skills and in those of `~/.agents`, Claude Code and Codex. In Cursor, `library router --project` with an open project makes it the project rule `.cursor/rules/specialist-roteador.mdc`.
R6. The router lines of a change name the manager's connector: `specialist-agent (MCP)`, or `specialist-agent (MCP, cmd /c npx)` when an entry was updated.
R7. Entries named `specialist-roteador` and `specialist-agent` that an older library build created are removed by the library only when its own marker is there ([old names](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#old-names-of-an-older-build)): the manager's router never has it, so its entries stay.
R8. The ranking of `find_skills` and what `load_skill` returns are the library's rules ([Router and MCP connector](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#router-and-mcp-connector)): local BM25, `limit` from 1 to 10, a profile only with 2 points or more, the body cut at 60,000 characters. For an item in the library, `howToEnable` is `specialist-agent library return <id> (vale na próxima sessão)`; for an item turned off in the AI's own settings, it says where to turn it on. The reply shape is in `mcp-connector.md` R5.
R9. A router that 3.2.0 wrote names the 3.2.0 tools (`achar_skills`, `carregar_skill`, `ativar_perfil`). The manager never rewrites it, on start, on update or when ensuring the router: it is in another tool's folder, the user did not confirm a change there, and the library removes a router only while its content is the one it recorded as created, so a rewritten one would stay behind when the library empties. The old router stays until then, and the connector answers its names (`mcp-connector.md` R19); the router created next names the English tools.

## Files

- `packages/core/src/node/context-controller.ts:37` — `MANAGER_ROUTER_NAME`; `:44` — `MANAGER_ROUTER_DESCRIPTION`; `:58` — `managerRouterSkill`; `:61` — `managerRouterRule`; `:64` — `MANAGER_SERVER_ARGS` (R1, R2, R3)
- `packages/core/src/node/context-controller.ts:73` — `claudeRouter`; `:88` — `cursorRouter`; `:101` — `codexRouter` (R3, R5)
- `packages/core/src/node/context-controller.ts:117` — `managerLine`; `:255` — `ensureRouter` (R6)
- `packages/cli/src/mcp/context-tools.ts:37` — `contextTools` (R8)
- `packages/cli/src/mcp/legacy-tools.ts:65` — `legacyRouterVisible`, the 3.2.0 router seen by the connector (R9)
- In the library: [router.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/router.ts), [ranking.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/ranking.ts), [legacy.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/legacy.ts) and `ensureRouter` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L248)

## Tests

- `packages/cli/test/controller.test.ts:171` — storing writes the manager's router and connector, never the library's, and returning takes them out (R1, R3, R4, R6); `:205` — the Cursor rule and `cmd /c npx` (R3, R5, R6)
- `packages/cli/test/controller.test.ts:217` — an enabled plugin and an inline Codex table; `:239` — a plugin of another project or turned off in this one (R3); `:229` — Cursor gets its own router (R4)
- `packages/cli/test/manager-store.test.ts:178` — the router is the 3.2.0 one with the English tool names, and storing more leaves the 3.2.0 router byte for byte; `:147` — returning everything takes out what 3.2.0 created (R1, R4, R7, R9)
- `packages/cli/test/controller.test.ts:91` — find, load, `howToEnable` and the unknown id (R8)

## Known failures

- The suggestion only exists through the MCP connector. There is no suggestion command in the terminal: the library's `suggest` and its hook are not in the manager.
- The ranking only looks at what is already installed or stored. It does not suggest catalog items to install: `search_catalog` is a word search ordered by stars.
- `load_skill` hands third-party instructions straight to the AI, without a content check.
- In the library: when an older library build's marked router made the manager's router visible to another AI (Cursor reading `~/.claude/skills`), the library cannot tell the connector entries apart and removes the manager's for that AI too. The manager creates it again the next time it ensures its router.
