# Agents in the catalog

> Status: planned · Area: core, operations, manager and site

## What it does

The catalog gets agents as an item type: an agent file that the AI calls for a task, such as reviewing, testing or designing. It installs, enables, disables and removes like the other types and goes through the same security read.

## Rules

R1. `tipos` gains the key `agent` ("Agente" in Portuguese, "Agent" in English). An item with `kind: 'agent'` uses the new install method `agentfile`: an https `url` of the repository and `arquivos[]`, paths of `.md` files inside it (`^[A-Za-z0-9._/-]+\.md$`, no `..`, from 1 to 20 files). Changes `core/catalog-format.md` R7 and R12.
R2. Installing copies each file to the user's agents folder in Claude Code (`~/.claude/agents/`), with the name of the source file. A file with the same name that did not come from the Specialist is not replaced: the plan stops and says which one it is.
R3. The plan shows, before the question, the name of each agent and what the file header asks for: `tools` and `model`, when they exist. A header that cannot be read is shown as "não lido" and does not block the install.
R4. Disabling moves the file to `~/.specialist-agent/disabled/agents/`; enabling moves it back. Removing deletes only the files the Specialist put there, noted in the registry. All with the usual confirmation.
R5. The scanner finds a standalone agent in `~/.claude/agents/*.md` and in `disabled/agents/`, with the key `agent:<arquivo>`. It links to the catalog only with a single answer, by the header's `name` and by the repository. An agent inside a plugin stays in the plugin's inventory (`manager/scan-installed.md` R13).
R6. The daily read starts to cover the `agent` type. The instruction rules already read `.md` files in `agents/` (`operations/catalog-security.md` R7). Changes R4 there.
R7. An agent whose `tools` asks for the terminal without restriction gets the finding `ferramenta-ampla`, of level `info`. It does not change the seal.
R8. Only Claude Code in this spec. In another AI, the item shows like the ones that do not fit it (`core/targets-and-dependencies.md`).
R9. A pack can mix agents and other types. The "Tipo" ("Type") filter of the site and the window gains "Agente", and search finds by the agent's name.
R10. The installer never runs anything from the file: it copies text. A file name outside the R1 pattern makes the item invalid in the build and in the core.
R11. Curation follows `docs/CURATION.md`: the same star threshold and the same checks as the other types.

## Files

- `packages/core/src/types.ts:5` — `InstallType` gains `agentfile`; `:8` — new fields of `InstallSpec` (R1)
- `packages/core/src/catalog.ts:67` — core validation; `scripts/validate.mjs:205` — the build one (R1, R10)
- `packages/core/src/plan.ts:133` — new step, next to `skilldir` (R2, R3)
- [specialist-context claude.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/claude.ts) and [specialist-context claude.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/claude.ts) — agents folder and inventory, which the controller already reads (R4)
- `apps/manager/src/agent/scanner.ts:83` — new source, after the skills; `apps/manager/src/agent/claude.ts:182` — folder read (R5)
- `scripts/security.mjs:95` — types read; `scripts/security-rules.mjs` — `ferramenta-ampla` (R6, R7)
- `data/catalogo.json` — key `agent` in `tipos` and the first items (R1, R11)
- `packages/core/src/filters.ts:217` — new type in the filters (R9)

## Tests

- `packages/core/test/core.test.ts` — valid `agentfile`; path with `..`, without `.md` or with 21 files refused; plan with `tools` and `model`; a third-party file with the same name stops the plan (R1 to R3, R10).
- `apps/manager/tests/agent/core.test.ts` — scanner finds an enabled and a disabled agent; link by `name` with a single answer; disable and enable move the file; remove does not touch a third-party file (R4, R5).
- `tests/test-security.mjs` — read of the `agent` type; `ferramenta-ampla` without changing the seal (R6, R7).
- `packages/core/test/filters.test.ts` — filter and search by agent (R9). `apps/web/test/data.test.ts` — `agent` item in the build (R1).

## Known failures

- Today the catalog has 7 types and none is agent (`core/catalog-format.md` R12): an agent only gets in inside a plugin.
- The core controller already stashes and restores the user's agents ([specialist-context claude.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/claude.ts)), but the window scanner does not list a standalone agent (`apps/manager/src/agent/scanner.ts:21`).
- Without `planned/security-phase-2.md`, the copy comes from the repository HEAD, not from the analyzed commit.
- Outside this spec: agents in Cursor and Codex; per-project agent (`.claude/agents`); editing the agent from the window.
