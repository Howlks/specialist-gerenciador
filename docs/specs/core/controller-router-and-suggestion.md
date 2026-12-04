# Controller: router and suggestion by task

> Status: partial · Area: core

## What it does

The router is a small skill that stays in the context and tells the AI to ask the connector only for what the task needs. `achar_skills` ranks the stored items, `carregar_skill` delivers the instructions on demand and `ativar_perfil` shows what the profile of an area would turn on. The manager keeps its own router and connector; the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `2.0.0`) creates and removes them and does the ranking.

## Rules

R1. The router is called `specialist-roteador`. Its description, in English, is the only part always in the context. Its text is the one 3.2.0 wrote, byte for byte.
R2. The body says: `achar_skills` with the task; `carregar_skill` with the id; `ativar_perfil` when the task needs several items of one area, with the warning that it changes nothing and returns the command for the user to run in the terminal.
R3. The `specialist-agent` connector is registered as `npx -y specialist-agent mcp --compact`: in `~/.claude.json` (with `type: "stdio"`), in Cursor's `mcp.json` and in Codex's `mcp_servers.specialist-agent` table. On Windows (`os: 'win'`), the three AIs get `command` `cmd` and `args` `["/c", "npx", "-y", "specialist-agent", "mcp", "--compact"]`. It is not registered when the entry already exists (in Codex, also as an inline table or with dotted keys), nor in Claude Code when the `specialist-agent` plugin is on where Claude Code loads it: in the user's scope or this project's, and not `false` in the user's or the project's `enabledPlugins`.
R4. When the router and the connector come and go is the library's rule ([Controller, "Router and MCP connector"](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#router-and-mcp-connector)): created after a change that leaves something of that AI stored, removed when its library empties with no active profile and only if the content is still the one created; on Windows a plain `npx` entry that was created becomes `cmd /c npx`. When an AI's router goes, Cursor, which relied on it and still has something stored, gets its own.
R5. The router is not created if one is already visible: in Claude Code, in `~/.claude/skills`; in Codex, in `~/.agents/skills` or `~/.codex/skills`; in Cursor, in its own skills and in those of `~/.agents`, Claude Code and Codex. In Cursor, `library router --project` with an open project makes it the project rule `.cursor/rules/specialist-roteador.mdc`.
R6. The router lines of a change name the manager's connector: `specialist-agent (MCP)`, or `specialist-agent (MCP, cmd /c npx)` when an entry was updated.
R7. Entries named `specialist-roteador` and `specialist-agent` that an older library build created are removed by the library only when its own marker is there ([old names](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#old-names-of-an-older-build)): the manager's router never has it, so its entries stay.
R8. The ranking of `achar_skills` and what `carregar_skill` returns are the library's rules ([Router and MCP connector](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#router-and-mcp-connector)): local BM25, `limite` from 1 to 10, a profile only with 2 points or more, the body cut at 60,000 characters. For an item in the library, `comoLigar` is `specialist-agent library return <id> (vale na próxima sessão)`; for an item turned off in the AI's own settings, it says where to turn it on. The reply shape is in `mcp-connector.md` R5.

## Files

- `packages/core/src/node/context-controller.ts:31` — `MANAGER_ROUTER_NAME`; `:38` — `MANAGER_ROUTER_DESCRIPTION`; `:52` — `managerRouterSkill`; `:55` — `managerRouterRule`; `:58` — `MANAGER_SERVER_ARGS` (R1, R2, R3)
- `packages/core/src/node/context-controller.ts:67` — `claudeRouter`; `:82` — `cursorRouter`; `:95` — `codexRouter` (R3, R5)
- `packages/core/src/node/context-controller.ts:111` — `managerLine`; `:163` — `ensureRouter` (R6)
- `packages/cli/src/mcp/context-tools.ts:58` — `contextTools`; `:45` — `loadReply` (R8)
- In the library: [router.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/router.ts), [ranking.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/ranking.ts), [legacy.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/legacy.ts) and `ensureRouter` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L248)

## Tests

- `packages/cli/test/controller.test.ts:171` — storing writes the manager's router and connector, never the library's, and returning takes them out (R1, R3, R4, R6); `:205` — the Cursor rule and `cmd /c npx` (R3, R5, R6)
- `packages/cli/test/controller.test.ts:217` — an enabled plugin and an inline Codex table; `:239` — a plugin of another project or turned off in this one (R3); `:229` — Cursor gets its own router (R4)
- `packages/cli/test/manager-store.test.ts:178` — the router byte for byte; `:147` — returning everything takes out what 3.2.0 created (R1, R4, R7)
- `packages/cli/test/controller.test.ts:91` — find, load, `comoLigar` and the unknown id (R8)

## Known failures

- The suggestion only exists through the MCP connector. There is no suggestion command in the terminal: the library's `suggest` and its hook are not in the manager.
- The ranking only looks at what is already installed or stored. It does not suggest catalog items to install: `search_catalog` is a word search ordered by stars.
- `carregar_skill` hands third-party instructions straight to the AI, without a content check.
- In the library: when an older library build's marked router made the manager's router visible to another AI (Cursor reading `~/.claude/skills`), the library cannot tell the connector entries apart and removes the manager's for that AI too. The manager creates it again the next time it ensures its router.
