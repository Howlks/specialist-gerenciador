# Manager across all AIs

> Status: planned · Area: manager

## What it does

The manager starts seeing Cursor and Codex, besides Claude Code. This first slice is the read: Installed lists the skills and MCP connectors of the three AIs, with each one's AI, and a skill that has a git repository updates and rolls back as in Claude Code. Enabling, disabling, removing, installing and Usage in the other two AIs are left for the next spec, `manage-cursor-and-codex` (see "Known failures"). Today, in both, only the context controller acts (`core/controller-adapters.md`).

## Rules

**Reading**
R1. For each AI present among Cursor and Codex (`presente()`, `core/controller-adapters.md` R1), the scan reads the adapter's `inventario` (`criarCursor`, `criarCodex`) with the agent's `home`, `env` and `os` and no open project, and creates one entry per skill and per MCP connector of the `usuario` scope. A missing AI gives no entry and no error. The source comes after the Claude Code connectors and before the folders, and the entries count as found in R7 and R10 of `scan-installed.md`. Changes `scan-installed.md` R1.
R2. The scan only reads: it runs no command and writes to no AI file and not to `~/.specialist-agent`. The snapshot of the files before and after is the same. A missing or unreadable AI file leaves the AI without that source; the other sources and the other AIs come out the same.
R3. Entry key: `cursor:skill:<pasta>`, `cursor:mcp:<nome>`, `codex:skill:<pasta>` and `codex:mcp:<nome>`. The Claude Code keys do not change, because `registry.json`, `status.json` and `versoes-anteriores.json` use them. `Entry` gains `ia` (`claude`, `cursor` or `codex`, the adapter ids in `packages/core/src/controlador/tipos.ts:6`; `claude` is still Claude Code): Claude Code plugins, skills and connectors get `claude`; folder, program and "já tenho" ("I have it") have none. Changes `scan-installed.md` R8.
R4. Each thing shows up once, in the AI that owns the folder. A skill that Cursor reads from `~/.claude/skills`, from `~/.codex/skills` or, with Codex present, from `~/.agents/skills` does not become a Cursor entry: `~/.claude/skills` belongs to Claude Code, `~/.codex/skills` belongs to Codex, and `~/.agents/skills` belongs to Codex and only to Cursor without Codex (`core/controller-adapters.md` R8, R9 and R11).
R5. Entry fields: `source` and `kind` `skill` or `mcp`; `id` is the folder or the connector name; `scope` is `user`; `enabled` is the item's `ligado` (a skill with `enabled = false` in Codex's `[[skills.config]]`, and a disabled connector, come out `false`). The skill carries `path`, `description`, `commit` and `remote` read from the folder's git (R5 of `scan-installed.md`) and `tokens` equal to the item's `custo`, the number from `specialist-agent context`. The connector carries `description`, `transport`, `alwaysLatest` and `version` as in R14 of scan, without `tokens`.
R6. The link to the catalog is the one of `scan-installed.md` R9, with the same index and single answer: a skill by name and, without it, by git repository; a connector by name. `installedIds` (`apps/manager/src/interface/src/state/derived.ts:15`) ignores entries with `ia` `cursor` or `codex`: today's install puts the thing in Claude Code, so an item that is only in Cursor stays offered in Discover, Packs and the drawer.
R7. The skill's `can`: `toggle` false, `remove` false, `open` true and `update` true only with a remote. The connector's `can`: all false. `toggle` and `remove` of these entries return `null` and nothing goes into the queue (`install-update-toggle-remove.md` R17). A skill with a remote follows today's rules, unchanged and with the confirmation in the window: the status comes from `git ls-remote` (`update-check.md` R4), updating keeps the version and runs `git pull --ff-only` in the real folder (`install-update-toggle-remove.md` R6 and R8) and rolling back uses `reset --keep` (`rollback-skip-whats-new.md` R4).
R8. `CODEX_HOME` from the agent's environment applies to Codex. Cursor reads `~/.claude/skills` fixed, without `CLAUDE_CONFIG_DIR` (`core/controller-adapters.md` R8). Changes the `CODEX_HOME` failure in `scan-installed.md`.

**Showing**
R9. In Installed, the source line of a Cursor and Codex skill is `<IA> · <pasta, com ~ no lugar da casa>` (the folder, with `~` in place of the home folder), and the connector's is `<IA> · MCP · <descrição>`. With entries from more than one AI, a row of chips `Todas`, `Claude Code`, `Cursor` and `Codex` shows, only for the AIs with at least 1 entry, each with its count. An entry without `ia` only shows in `Todas`. The filter stays in memory and the texts come out in Portuguese and English. A new row next to R7 and R8 of `installed-screen.md`.
R10. An entry with `ia` `cursor` or `codex` has no usage: `usageOf` gives `null`, the column shows `—` (`installed-screen.md` R13), and it does not go into "sem uso" or into the lines of the "Uso" ("Usage") screen. Claude Code history is never attributed to it by name. Changes `usage.md` R9 to R11.

## Files

- `apps/manager/src/agent/scanner.ts:180` — `scan`: adds the new source at `:183` and puts its `itemId` values into `known` (`:184`) (R1)
- new: `apps/manager/src/agent/other-ais.ts` — reads the adapters, applies the folder owner and builds the entries (R1 to R8)
- `packages/core/src/node/controlador/cursor.ts:35` and `packages/core/src/node/controlador/codex.ts:37` — `inventario`, used unchanged; `packages/core/src/node/controlador/adaptador.ts:57` — `Adaptador`
- `apps/manager/src/shared/types.ts:40` — `Entry` gains `ia` (R3)
- `apps/manager/src/interface/src/state/derived.ts:15` — `installedIds` (R6); `:57` — `usageOf` (R10); `:102` — `sourceLine` (R9)
- `apps/manager/src/interface/src/features/usage/UsageScreen.tsx:70` — lines of the Usage screen (R10)
- `apps/manager/src/interface/src/features/installed/EntryTable.tsx:18` and `apps/manager/src/interface/src/state/store.ts:46` — chip row and filter by AI (R9); texts in `apps/manager/src/interface/src/i18n/pt/base.ts:134` and `apps/manager/src/interface/src/i18n/en/base.ts:135`
- `apps/manager/src/interface/src/api/demo/data.ts:35` — Cursor and Codex entries in demo mode

## Tests

- **Reading (R1 to R8):** `apps/manager/tests/agent/core.test.ts` (changes) — fake home with Cursor (skill with `.git`, `mcp.json` with `playwright`), Codex (its own `CODEX_HOME`, `config.toml` with a connector `enabled = false` and `[[skills.config]]` disabling a skill) and a skill in `~/.claude/skills`: the R3 keys; the Claude skill becomes a single entry; `~/.agents/skills` belongs to Codex with it and to Cursor without it; `ia`, `enabled`, `tokens` equal to the adapter's `custo` and `itemId` through the catalog index; without `~/.cursor`, no entry; a broken `mcp.json` leaves the rest; the file snapshot unchanged (`snapshot`, `packages/core/test/fake-home.ts:15`).
- **Update and roll back (R7):** `apps/manager/tests/agent/versions.test.ts` (changes) — a `cursor:skill:` entry with a remote: `can.update` true, the step is the `pull` in the real folder and the version is kept; without a remote, `can.update` false. `apps/manager/tests/agent/confirmation.test.ts` (changes) — `toggle` and `remove` of `cursor:mcp:` and `codex:skill:` return `null`.
- **Showing (R6, R9, R10):** `apps/manager/tests/interface/app.test.tsx` (changes) — demo with a Cursor skill and a Codex skill: written source, chips with count and filter, `—` in usage, the Usage screen without them and an item only in Cursor still offered in Discover.

## Known failures

- The scan only builds the list with the Claude Code sources (`apps/manager/src/agent/scanner.ts:183`, `apps/manager/src/agent/env.ts:41`), and `Entry` has no `ia` (`apps/manager/src/shared/types.ts:40`). The key is `skill:<pasta>` (`apps/manager/src/agent/scanner.ts:83`): two AIs with the same folder would share `registry.json`, `status.json` and the kept versions.
- `toggleSteps` and `removeSteps` only touch `~/.claude` and `~/.specialist-agent/disabled` (`apps/manager/src/agent/ops.ts:123`, `apps/manager/src/agent/claude.ts:244`): with `can.toggle` true on a Cursor skill, the step would move the wrong folder. Hence R7.
- Usage is attributed by name (`apps/manager/src/interface/src/state/derived.ts:73-74`), and the Usage screen counts every skill and connector as 0 usage (`apps/manager/src/interface/src/features/usage/UsageScreen.tsx:70`). Without R10, the Cursor skill would take the usage of the Claude Code one.
- Two skill token counts: `descrição/4 + 20` in the manager (`apps/manager/src/agent/scanner.ts:95`) and `custoListagem` in the core (`packages/core/src/controlador/tokens.ts:15`). The list adds numbers from two counts until the Claude Code one moves to the core.
- The manager has its own Claude Code read (`apps/manager/src/agent/claude.ts:114`) and its own catalog index (`apps/manager/src/agent/catalog.ts:131`), and the core has its own (`packages/core/src/node/controlador/claude.ts:48`, `packages/core/src/controlador/catalogo.ts:28`), against the "only once" rule of `AGENTS.md`.
- The controller's library does not show: the manager does not use `universo` (`packages/core/src/node/controlador/controlador.ts:139`). A skill stashed by `library store` or by a profile disappears from Installed, and the manager's disable uses another folder (`apps/manager/src/agent/env.ts:56`).
- Codex with `mcp_servers` as an inline table or a dotted key does not list the connectors (`packages/core/src/node/controlador/codex.ts:22`); the same applies here.
- `sourceLine` writes `~/.claude/skills/` for every skill (`apps/manager/src/interface/src/state/derived.ts:104`).
- suspected: with `CLAUDE_CONFIG_DIR` set, the content of `~/.claude/skills` that Cursor reads is listed by no one: the manager's Claude Code reads the replaced folder (`apps/manager/src/agent/env.ts:42`) and R4 removes the skill from Cursor.
- suspected: a skill installed in more than one AI through a symbolic link to the same folder shows once per AI, and an update runs `git pull` in the real folder and applies to all (`apps/manager/src/agent/ops.ts:106`).
- Only the user scope: Cursor rules, commands and agents, and project connectors and skills, do not show (`packages/core/src/node/controlador/cursor.ts:44`), like the Claude Code project connectors in `scan-installed.md`.
- Outside this spec: enabling, disabling and removing Cursor and Codex skills and connectors (`apps/manager/src/agent/ops.ts:123`). Owner: `manage-cursor-and-codex`, which builds on the core library's `guardar` and `devolver` (`core/controller-library.md`), with the list showing the stashed item as disabled, and on removing through the trash with confirmation in the window.
- Outside this spec: installing in Cursor and Codex (`packages/core/src/filters.ts:158`). Owner: `manage-cursor-and-codex`, which derives the recipe (a skill with the AI's `-a`, a connector through the adapter from the `mcp` field of `install-from-web.md` R14, plugins only in Claude Code), shows the destination AI in the window's plan and makes `installedIds` per AI.
- Outside this spec: Cursor and Codex skill and connector usage, and connector `tokens` (estimate with `~`, `core/controller-cost-measurement.md` R10). Owner: `manage-cursor-and-codex`; until then R10 applies and the column shows `—`. The controller's usage source (`advisor.md`, "Usage source") is the same question.
