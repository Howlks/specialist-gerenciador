# Controller: router and suggestion by task

> Status: partial · Area: core

## What it does

The router is a small skill that stays in the context and tells the AI to ask the connector only for what the task needs. `find_skills` ranks the stored items, `load_skill` delivers the instructions on demand and `activate_profile` shows what the profile of an area would turn on. The manager keeps its own router and connector; the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `3.2.1`) creates and removes them and does the ranking.

## Rules

R1. The router is called `specialist-router`. Its description, in English, is the only part always in the context. Its text is the one 3.2.0 wrote, with the English tool names in place of the 3.2.0 ones (R9), plus `recommend` (`advisor.md`).
R2. The body says: `find_skills` with the task; `load_skill` with the id; `activate_profile` when the task needs several items of one area, with the warning that it changes nothing and returns the command for the user to run in the terminal; `recommend` when nothing stored fits or the user asks what they need, explaining and asking first.
R3. The `specialist-agent` connector is registered as `npx -y specialist-agent mcp --compact`: in `~/.claude.json` (with `type: "stdio"`), in Cursor's `mcp.json` and in Codex's `mcp_servers.specialist-agent` table. On Windows (`os: 'win'`), the three AIs get `command` `cmd` and `args` `["/c", "npx", "-y", "specialist-agent", "mcp", "--compact"]`. It is not registered when the entry already exists (in Codex, also as an inline table or with dotted keys), nor in Claude Code when the `specialist-agent` plugin is on where Claude Code loads it: in the user's scope or this project's, and not `false` in the user's or the project's `enabledPlugins`.
R4. When the router and the connector come and go is the library's rule ([Controller, "Router and MCP connector"](https://github.com/Howlks/specialist-agent/blob/v3.2.1/docs/areas/controller.md#router-and-mcp-connector)): created after a change that leaves something of that AI stored or a profile active, and from then on they stay, also when its library empties. `"router": false` in `profiles.json`, written by hand, turns them off: none is created, `library router` says so with the file, and what was created leaves at the next change of that AI, only if the content is still the one created. On Windows a plain `npx` entry that was created becomes `cmd /c npx`.
R5. The router is not created if one is already visible: in Claude Code, in `~/.claude/skills`; in Codex, in `~/.agents/skills` or `~/.codex/skills`; in Cursor, in its own skills and in those of `~/.agents`, Claude Code and Codex. In Cursor, `library router --project` with an open project makes it the project rule `.cursor/rules/specialist-router.mdc`.
R6. The router lines of a change name the manager's connector: `specialist-agent (MCP)`, or `specialist-agent (MCP, cmd /c npx)` when an entry was updated. The terminal shows `- <path>` as "tirei" ("removed") and `= <path>`, what the person changed, as "foi mudado por você e ficou no lugar" ("was changed by you and stayed in place").
R6a. `agent uninstall` without `--all-data` leaves both where they are. It names the AIs that have them and gives the command that takes them out, `npx specialist-agent agent uninstall --all-data`. With none created it says nothing about them.
R7. The library never adopts or removes a router or connector it did not record in the current manifest ([files of an older version](https://github.com/Howlks/specialist-agent/blob/v3.2.1/docs/areas/controller.md#files-of-an-older-version)): the router a 3.2.0 manager wrote under its Portuguese name and its connector entry stay where they are (`planned/english-names.md` R26).
R8. The ranking of `find_skills` and what `load_skill` returns are the library's rules ([Router and MCP connector](https://github.com/Howlks/specialist-agent/blob/v3.2.1/docs/areas/controller.md#router-and-mcp-connector)): local BM25, `limit` from 1 to 10, a profile only with 2 points or more, the body cut at 60,000 characters. For an item in the library, `howToEnable` is `specialist-agent library return <id> (vale na próxima sessão)`; for an item turned off in the AI's own settings, it says where to turn it on. The reply shape is in `mcp-connector.md` R5.
R9. A router that 3.2.0 wrote names the 3.2.0 tools (`achar_skills`, `carregar_skill`, `ativar_perfil`). The manager never rewrites or removes it: it is in another tool's folder and the user did not confirm a change there. Since R26 its name is not the router's, so the manager does not see it; since R28 the connector does not answer its tool names (`mcp-connector.md` R19), and the router the manager creates names the English tools.

## Files

- `packages/core/src/skill-text.ts` — `MANAGER_ROUTER_NAME`; `packages/core/src/node/context-controller.ts:61` — `MANAGER_ROUTER_DESCRIPTION`; `:76` — `managerRouterSkill`; `:79` — `managerRouterRule`; `:82` — `MANAGER_SERVER_ARGS` (R1, R2, R3)
- `packages/core/src/node/context-controller.ts:91` — `claudeRouter`; `:106` — `cursorRouter`; `:119` — `codexRouter` (R3, R5)
- `packages/core/src/node/context-controller.ts:152` — `managerLine` (R6); `packages/cli/src/commands/library.ts:47` — `routerLine` (R6); `packages/cli/src/agent/installation.ts:534` — `routerStays` (R6a)
- `packages/cli/src/mcp/context-tools.ts:51` — `contextTools` (R8)
- In the library: [router.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/router.ts), [ranking.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/ranking.ts), [legacy.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/legacy.ts) and `ensureRouter` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L248)

## Tests

- `packages/cli/test/controller.test.ts:172` — storing writes the manager's router and connector, never the library's, and returning leaves them; "router": false takes them out, keeps what the person changed and is told by `library router` (R1, R3, R4, R6); `:205` — the Cursor rule and `cmd /c npx` (R3, R5, R6)
- `packages/cli/test/controller.test.ts:217` — an enabled plugin and an inline Codex table; `:239` — a plugin of another project or turned off in this one (R3); "Cursor reads Claude Code's router" — it keeps it when Claude Code's library empties (R4)
- `packages/cli/test/manager-store.test.ts:87` — the router is the 3.2.0 one with the English name and tool names, plus `recommend`; `:73` — storing leaves the 3.2.0 router and files byte for byte (R1, R7, R9)
- `packages/cli/test/controller.test.ts:91` — find, load, `howToEnable` and the unknown id (R8)
- `packages/cli/test/agent.test.ts` — "uninstall without --all-data says where the router stays" (R6a)

## Known failures

- The suggestion only exists through the MCP connector. There is no suggestion command in the terminal: the library's `suggest` and its hook are not in the manager.
- The ranking of `find_skills` only looks at what is already installed or stored. What to install comes from `recommend` (`advisor.md`).
- `"router": false` is written by hand: no command and no screen sets it.
- `load_skill` hands third-party instructions straight to the AI, without a content check.
- After R26, a router and connector entry a 3.2.0 manager created stay in the AI's folders until the user removes them: nothing records them any more. The old router counts as an ordinary skill, so a profile or `library store --all` can stash it.
