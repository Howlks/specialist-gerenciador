# Claude Code plugin and marketplace

> Status: partial · Area: core

## What it does

The repository is a Claude Code plugin marketplace with a single plugin. The plugin registers the Specialist Agent MCP connector. It is the way to get the connector without installing the manager. The marketplace lists only this plugin; offering the catalog's plugins through it is `planned/install-from-web.md` R1.

## Rules

**Marketplace and plugin**

R1. `.claude-plugin/marketplace.json` declares the `specialist-agent` marketplace, owner `Howlks`, with one plugin with `source` `./plugins/specialist-agent`.
R2. The plugin has `plugin.json` (name, description, author, MIT license), `.mcp.json` and the launcher `bin/conector.mjs`.
R3. `.mcp.json` registers `specialist-agent` with `command` `node` and `args` `["${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs"]`. The launcher opens `npx -y specialist-agent@<CLI_VERSION> mcp`, plus `--compacto` when `CLI_VERSION` comes after `LAST_WITHOUT_COMPACT` (`3.2.0`, the last release without the flag, which stops with `Opção desconhecida: --compacto`), with input and output connected to the process: through `cmd /c npx` on Windows and through `npx` on the other systems. It exits with the child's code. `--compacto` is the same as the router registers (`controller-router-and-suggestion.md` R3) and as the manual path in the terminal help (`claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp --compacto`, `packages/cli/src/help.ts:162`), and the npm package is called `specialist-agent`.
R13. `CLI_VERSION` in the launcher is the released CLI version, the same as `packages/cli/package.json`: `node scripts/version.mjs --aplicar <versão>` writes both, the release commit stages both (`operations/versioning-and-release.md` R9), and a launcher without that line stops the release. The manual path in the help has no version and takes the latest one.
R4. The plugin brings no skills, hooks, commands or agents.
R5. The install is `/plugin marketplace add Howlks/specialist-gerenciador` and then installing the `specialist-agent` plugin.

**In the controller**

R6. The controller treats as protected every plugin whose id, before the `@`, is `specialist-agent`, from any marketplace. A protected plugin never goes to the library (`gerenciavel` false).
R7. The router does not register the connector in `~/.claude.json` when `mcpServers.specialist-agent` already exists there, or when `installed_plugins.json` has a `specialist-agent@<any marketplace>` plugin, in any scope, that the user's `enabledPlugins` does not mark as `false`.
R8. In the inventory, the protected plugin shows with the reason `conector do Specialist Agent`.
R9. The `achar_skills` search skips the protected plugin and its parts.
R10. The plugin's token cost adds the listing of its parts and the MCP connectors of its `.mcp.json` (with or without the `mcpServers` key) plus those of the `mcpServers` of `plugin.json` (an object, a path relative to the plugin folder or a list of both), as in `manager/usage.md` R17 (`packages/core/src/node/controlador/conectores-de-plugin.ts:28`).

**Manifest and requirements**

R11. `marketplace.json` also brings `owner.email` and `metadata.description`. The plugin entry brings `description`, `license` `MIT`, `homepage`, `repository`, `keywords` and `category` `productivity`.
R12. The plugin's README asks for Node.js 20 or newer, the same `engines` `>=20` as `packages/cli/package.json`.

## Files

- `.claude-plugin/marketplace.json` — marketplace
- `plugins/specialist-agent/.claude-plugin/plugin.json` — plugin manifest
- `plugins/specialist-agent/.mcp.json` — connector registration
- `plugins/specialist-agent/bin/conector.mjs` — launcher: pinned `CLI_VERSION`, `--compacto` only past `LAST_WITHOUT_COMPACT`, chooses `cmd /c npx` or `npx` and passes on the exit code
- `scripts/version.mjs` — `pinConnector`, called by `apply` (R13)
- `plugins/specialist-agent/README.md` — install and Node requirement
- `packages/core/src/node/controlador/adaptador.ts:73` — `protegido`
- `packages/core/src/node/controlador/claude.ts:86` — plugins in the inventory, cost and reason
- `packages/core/src/node/controlador/claude.ts:179` — `temConector`
- `packages/core/src/node/controlador/controlador.ts:401` — `achar` skips protected items

## Tests

- `packages/cli/test/marketplace.test.ts` — marketplace name and owner, `source` in `./plugins/`, name and MIT license of `plugin.json`, exact content of `.mcp.json`, the launcher command per system (pinned version), `CLI_VERSION` equal to the CLI package version, and the link with the terminal help and the package name. `--compacto` only for versions after `3.2.0`, and the CLI source accepts every argument the launcher passes (R3). Runs the launcher with a fake `npx` in the PATH and checks the arguments and the exit code.
- `tests/test-version.mjs` — `pinConnector` writes the version and refuses a launcher without `CLI_VERSION`, and the release `git add` takes the launcher (R13).
- No test: the plugin installed in a real Claude Code (Windows included); the test runs the launcher with a fake `npx`.
- `packages/core/test/controller-adapters.test.ts:61` — plugin connectors in `.mcp.json` without the `mcpServers` key and in `plugin.json` by path or list; an absolute path or one pointing outside the folder stays out of the cost (R10).
- `packages/core/test/controller-adapters.test.ts:122` — plugin installed in the user scope, without an entry in `enabledPlugins`: the router does not register the connector. It does not cover a disabled plugin or the project scope.

## Known failures

- Waits on the repository going public: `/plugin marketplace add Howlks/specialist-gerenciador` only works with the public repository.
- The plugin cost in the core does not read the marketplace entry: connectors declared only there (plugin with `strict: false`) stay out of the count. The manager reads it, for usage (`manager/usage.md` R17). `packages/core/src/node/controlador/claude.ts:100`
- `temConector` (`packages/core/src/node/controlador/claude.ts:177-179`) does not read `scope` or `projectPath` from `installed_plugins.json`, or the project's `enabledPlugins`. A plugin installed only in another project's scope, or disabled only in this project, counts as enabled, and the router registers no connector. The inventory (`packages/core/src/node/controlador/claude.ts:94-96`) gets this count right.
