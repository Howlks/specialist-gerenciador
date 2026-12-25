# Claude Code plugin and marketplace

> Status: partial · Area: core

## What it does

The repository is a Claude Code plugin marketplace. Its own plugin registers the Specialist Agent MCP connector: the way to get the connector without installing the manager. The marketplace also offers the catalog's plugins, generated from the public catalog (`site/install-with-ai.md` R9).

## Rules

**Marketplace and plugin**

R1. `.claude-plugin/marketplace.json` declares the `specialist-agent` marketplace, owner `Howlks`, with this plugin first, `source` `./plugins/specialist-agent`. `scripts/data.mjs` writes the file (`HOUSE_MARKETPLACE` in `packages/core/src/web-install.ts`); the catalog plugins follow (`site/install-with-ai.md` R9). Do not edit it by hand.
R2. The plugin has `plugin.json` (name, description, author, MIT license), `.mcp.json` and the launcher `bin/conector.mjs`.
R3. `.mcp.json` registers `specialist-agent` with `command` `node` and `args` `["${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs"]`. The launcher opens `npx -y specialist-agent@<CLI_VERSION> mcp`, plus `--compact` when `CLI_VERSION` comes after `LAST_WITHOUT_COMPACT` (`3.2.0`, the last release without the flag, which stops with `Opção desconhecida: --compact`), with input and output connected to the process: through `cmd /c npx` on Windows and through `npx` on the other systems. It exits with the child's code. `--compact` is the same as the router registers (`controller-router-and-suggestion.md` R3) and as the manual path in the terminal help (`claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp --compact`, `packages/cli/src/help.ts:162`), and the npm package is called `specialist-agent`.
R13. `CLI_VERSION` in the launcher is the released CLI version, the same as `packages/cli/package.json`: `node scripts/version.mjs --aplicar <versão>` writes both, the release commit stages both (`operations/versioning-and-release.md` R9), and a launcher without that line stops the release. The manual path in the help has no version and takes the latest one.
R4. The plugin brings no skills, hooks, commands or agents.
R5. The install is `/plugin marketplace add Howlks/specialist-gerenciador` and then installing the `specialist-agent` plugin.

**In the controller**

The controller is the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `3.2.1`); R6, R9 and R10 are its rules ([Controller](https://github.com/Howlks/specialist-agent/blob/v3.2.1/docs/areas/controller.md#ais-and-what-each-adapter-reads)), and R7 is the manager's router.

R6. The controller treats as protected every plugin whose id, before the `@`, is `specialist-agent` (or the library's own `specialist-context`), from any marketplace. A protected plugin never goes to the library (`manageable` false).
R7. The manager's router does not register the connector in `~/.claude.json` when `mcpServers.specialist-agent` already exists there, or when a `specialist-agent@<any marketplace>` plugin is on where Claude Code loads it: installed in the user's scope or in this project's, and not `false` in the user's or the project's `enabledPlugins`.
R8. In the `context` table, the protected plugin shows as `fixo`.
R9. The `find_skills` search skips the protected plugin and its parts.
R10. The plugin's token cost adds the listing of its parts and the MCP connectors of its `.mcp.json` (with or without the `mcpServers` key), of the `mcpServers` of `plugin.json` (an object, a path relative to the plugin folder or a list of both) and of its entry in the marketplace, as in `manager/usage.md` R17.

**Manifest and requirements**

R11. `marketplace.json` also brings `owner.email` and `metadata.description`. The plugin entry brings `description`, `license` `MIT`, `homepage`, `repository`, `keywords` and `category` `productivity`.
R12. The plugin's README asks for Node.js 20 or newer, the same `engines` `>=20` as `packages/cli/package.json`.

## Files

- `.claude-plugin/marketplace.json` — marketplace, generated; `packages/core/src/web-install.ts:232` — `HOUSE_MARKETPLACE`, its top and this plugin's entry
- `plugins/specialist-agent/.claude-plugin/plugin.json` — plugin manifest
- `plugins/specialist-agent/.mcp.json` — connector registration
- `plugins/specialist-agent/bin/conector.mjs` — launcher: pinned `CLI_VERSION`, `--compact` only past `LAST_WITHOUT_COMPACT`, chooses `cmd /c npx` or `npx` and passes on the exit code
- `scripts/version.mjs` — `pinConnector`, called by `apply` (R13)
- `plugins/specialist-agent/README.md` — install and Node requirement
- `packages/core/src/node/context-controller.ts:94` — `claudeRouter`, which looks for the plugin where Claude Code loads it (R7)
- In the library: `isProtected` in [adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/adapter.ts#L76) (R6), the plugins in the inventory in [claude.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/claude.ts#L146) and [plugin-servers.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/plugin-servers.ts) (R10), `find` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L592) (R9)

## Tests

- `packages/cli/test/marketplace.test.ts` — marketplace name and owner, this plugin first with `source` in `./plugins/`, name and MIT license of `plugin.json`, exact content of `.mcp.json`, the launcher command per system (pinned version), `CLI_VERSION` equal to the CLI package version, and the link with the terminal help and the package name. `--compact` only for versions after `3.2.0`, and the CLI source accepts every argument the launcher passes (R3). Runs the launcher with a fake `npx` in the PATH and checks the arguments and the exit code.
- `tests/test-version.mjs` — `pinConnector` writes the version and refuses a launcher without `CLI_VERSION`, and the release `git add` takes the launcher (R13).
- No test: the plugin installed in a real Claude Code (Windows included); the test runs the launcher with a fake `npx`.
- `packages/cli/test/controller.test.ts:217` — plugin installed in the user scope, without an entry in `enabledPlugins`: the router does not register the connector; `:239` — a plugin of another project's scope, or turned off in this project, does not stand in for it (R7).
- `packages/cli/test/controller.test.ts:171` — the manager's connector is never stored (R6).
- The library's own tests: plugin connectors in `.mcp.json`, `plugin.json` and the marketplace entry, and protected plugins, in `test/core/controller-adapters.test.ts` (R6, R9, R10).

## Known failures

None known.
