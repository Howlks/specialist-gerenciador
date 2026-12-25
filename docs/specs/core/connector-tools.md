# Connector tools

> Status: ready · Area: core

## What it does

An MCP connector puts each of its tools (name, description and input schema) in the AI's context. The catalog lists a connector's tools before install, as its author documents them, so the person sees what it brings and about what it weighs. The site's drawer and item page, the window's drawer and the terminal's MCP connector (`get_item`) show the same list. After install, the window shows what the person's computer measured.

## Rules

R1. Optional item fields: `tools`, a list of `{ name, desc, descEn? }` (`desc` in Portuguese, `descEn` in English); `toolsCheckedAt`, the day someone checked the list (`YYYY-MM-DD`); and `toolsSource`, where it came from. Today `toolsSource` is only `author`: the repository's README or the documentation it links to, never a guess. A tool behind an opt-in flag that the catalog's install line does not pass is left out.
R2. Both validations apply the same rules (`connectorToolsProblems`): `tools` is a non-empty list of at most `MAX_TOOLS` (100); each `name` matches `^[A-Za-z0-9_.-]{1,64}$` and appears once; `desc` and `descEn` have 1 to `MAX_TOOL_DESC` (160) characters; a tool has no other key. `toolsCheckedAt` is a real calendar date and `toolsSource` is `author`. `toolsCheckedAt`, `toolsSource` and `toolsTok` only come with `tools`, and `tools` only on an MCP connector (`kind` `mcp`): a skill, a plugin or an app with a list is refused. The build validation also requires `descEn` on every tool, so the English screens never fall back.
R3. `toolsCheckedAt` cannot be in the future (one day of slack for the time zones). The build always checks it; the core checks it only with `checkFuture`, on a downloaded or cached catalog, as it does `updatedAt` (`core/catalog-validate-download.md`), so a computer whose clock is behind still reads the bundled catalog.
R4. The public catalog passes `tools`, `toolsCheckedAt` and `toolsSource` through as they are and writes `toolsTok`: `listedToolsTokens`, the `estimateTokens` of specialist-context applied to each name and each description (the English one, else the Portuguese one). The catalog has no input schemas, so the estimate leaves them out and the real cost is higher. A `toolsTok` written by hand is dropped.
R5. `get_item` of the MCP connector returns `tools`: `source`, `checkedAt`, `estimatedTokens` (the build's `toolsTok`, or the same helper for a catalog built before it), `estimateNote` (in English, says the schemas are left out) and `list` (`name`, `description` in the connector's language, the Portuguese one when there is no English one). `null` for an item without a list.
R6. Site drawer, item page and window drawer, in "Visão geral" ("Overview"), after the advanced-use warning: the "Ferramentas" ("Tools") section with "N ferramentas na lista do autor, conferida em D" ("N tools in the author's list, checked on D"), each tool's name and description, and "~N tokens" marked as an estimate from the names and descriptions only, without each tool's parameters. Without a list, the section does not exist.
R7. Window, on an installed connector (opened by key, or by id from the catalog, which then reads the installed entry): the agent reads `mcp-measurements.json` in `~/.specialist-agent` (written by `specialist-agent context --measure`, the library's measurement; `readMeasurements` and `measurementKey` of specialist-context), only reads it and never starts a connector to measure it. With a measurement, "N tokens, medidos no seu computador em D" (the library's full cost of every tool plus the instructions) replaces the estimate. When the measured tools are not the listed ones (another name on either side; order does not count), the measured list shows below, with "A versão instalada não traz as mesmas ferramentas da lista do autor." when there is a list. A measured connector without a list shows only the measured list.

## Files

- `packages/core/src/connector-tools.ts:43` — `connectorToolsProblems` (R2, R3); `:86` — `toolDesc`; `:89` — `toolNamesDiffer` (R7)
- `packages/core/src/node/connector-tools.ts:13` — `listedToolsTokens` (R4); `:22` — `connectorMeasurements` (R7)
- `packages/core/src/catalog.ts:107` — the core validation calls it with `checkFuture` (R3)
- `scripts/validate.mjs:254` — `validateTools`, the build validation with `descEn` (R2)
- `scripts/public-catalog.mjs:61` — `toolsTok` (R4)
- `packages/core/src/mcp-catalog.ts:50` — `connectorTools`, the `tools` of `get_item` (R5)
- `apps/web/src/features/drawer/ConnectorTools.tsx:10` — `ConnectorTools`, drawer and item page (R6)
- `apps/manager/src/agent/scanner.ts:116` — the measurement of each installed connector (R7)
- `apps/manager/src/interface/src/features/drawer/ConnectorTools.tsx:23` — `ConnectorTools`, the window's section (R6, R7)
- `data/catalog.json` — the lists, drafted from each README

## Tests

- `packages/core/test/connector-tools.test.ts` — the format, the limits and the date in both validations, the bundled catalog read without the future check, the build's `descEn`, a list refused outside an MCP connector (R1 to R3); the estimate, the public catalog passing the list through and dropping a hand-written `toolsTok` (R4); the measurement by the library's key, a missing or unreadable file, and the difference by name (R7)
- `packages/cli/test/cli.test.ts` — `get_item` with the list in each language, the estimate and `null` without a list (R5)
- `apps/web/test/connector-tools.test.tsx` — the drawer in Portuguese and English, the singular, no section without a list, and the item page with an `h2` (R6)
- `apps/manager/tests/agent/scan-on-library.test.ts` — the scan of a fake home gives a measured connector its measurement by the library's key, writes nothing, and none to one never measured (R7)
- `apps/manager/tests/interface/connector-tools.test.tsx` — the list and the estimate before install, English, the measured cost in place of the estimate, also opened by id from the catalog, the measured list only when it differs, a measurement alone (R6, R7)

## Known failures

- The lists are drafts from each README (`toolsSource: author`) and wait for the owner's review. The READMEs of ComfyUI MCP, Supabase MCP, Task Master, Magic (21st), Unity MCP, Godot MCP, Godot AI, GhidraMCP, IDA MCP, radare2 MCP and Burp MCP do not name every tool the server sends, so those connectors have no list yet.
- A README describes its latest version, while the catalog pins one (`@playwright/mcp@0.0.86`, for example): the list can be ahead of the installed version. R7 shows the difference once the person measures.
- Connectors installed by a plugin and remote (http) connectors never get a measurement in the window, even after `specialist-agent context --measure`: the scan only matches the user's servers in `~/.claude.json` by `measurementKey`, and the library skips a remote server. Today that is Chrome DevTools MCP (`chrome-devtools`, a Claude Code plugin) and x64dbg-MCP Server (`x64dbg-mcp`, `--transport http`); both keep the author's list and the estimate.
- The window does not measure: without `specialist-agent context --measure` run in the terminal, an installed connector keeps the author's list and the estimate.
