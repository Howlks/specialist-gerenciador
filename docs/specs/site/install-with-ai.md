# Install with your AI

> Status: ready · Area: site and core

## What it does

The item drawer, the item page, the pack page and My setup have an "Instalar na sua IA" ("Install in your AI") box.
It asks once which AI the user has and then shows the path that AI accepts, item by item: the manager's "Instalar" button, the item's own commands, "Já vem no Claude" ("Already in Claude"), or "Sem caminho nesta IA" ("No path in this AI") with today's path.
The site only shows the path. The user copies and runs it; nothing changes on the computer through the site.
This is slice 1 of `planned/install-from-web.md`: the marketplace, the `.zip` and the Cursor and VS Code links are still there.

## Rules

R1. The AI lives in the `ia` field of `specialist-agent-v1` ([local-state.md](local-state.md) R1): `gerenciador`, `claude` (Claude Code, the same id as the controller's), `claude-web` (the Claude chat), `cursor` or `vscode`. On read, any other value, or a value that is not text, becomes `''`. The choice stays after reloading the page.
R2. The AI list, the table of R4 and the list rule of R5 live in `packages/core/src/web-install.ts`, with no `node:*` and no `core/node/*` import, so the site and later the hosted connector use the same functions.
R3. `gerenciador` is in the list only with a published agent (a valid `app.agente.url`, [one-click.md](one-click.md) R1), and then it is the first one. A saved `gerenciador` without a published agent counts as `''`, so the box asks again. With `gerenciador`, the box shows the screen's own one-click links: in the drawer and on the item page the "Instalar com um clique" ("Install in one click") and "Remover" ("Remove") links ([one-click.md](one-click.md) R12), on the pack page the pack's links (R15) and in My setup the manager card (R16). With any other AI there is no `specialist-agent://` button in the box.
R4. With `ia` empty the box asks "Qual IA você usa?" ("Which AI do you use?") with one button per AI of R3 and shows no path. With `ia` set it shows the AI's name after "Caminho para:" ("Path for:"), the path, and "Trocar IA" ("Change AI"), which empties `ia` and asks again. The first row of the table that matches the AI and the item applies:

| `ia` | Item | Path |
| --- | --- | --- |
| `gerenciador` | any item | the one-click links of R3 |
| `claude` | `kind` `plugin`, `mod`, `skill` or `mcp`, with `ccpc` in `env`, `i.t` `cmd` and at least one command in `i.c` | the commands of `i.c`, in order |
| `claude-web` | `chat` equal to `builtin` | "Já vem no Claude" |
| any | the rest, including every `cursor` and `vscode` item | "Sem caminho nesta IA" and today's path (the manager or the install script) |

An item curation blocked (`seg.revisado.bloqueado`) has no path in the box, whatever the AI.
R5. In a pack and in My setup the box applies the table item by item, in the list order (the pack's items; the My setup items still to install). The items with a path come first, each with its name; the items with no path go together at the end, under one "Sem caminho nesta IA". My setup with nothing to install shows the manager card with no box.
R6. A command path shows the whole text before the copy button: every command of `i.c`, one per line, with no `…` and no CSS truncation (the box wraps the text). The item's `SecuritySeal` sits next to the path, for commands and for "Já vem no Claude".

## Files

- `packages/core/src/web-install.ts:5` — `WEB_AIS`; `:9` — `readAI` (R1); `:14` — `aiChoices`; `:19` — `effectiveAI` (R3); `:44` — `webPath`, the table (R4); `:55` — `webPlan`, item by item (R5)
- `apps/web/src/lib/state.ts:113` — `ia` in `clearState` (R1)
- `apps/web/src/features/app/InstallWithAI.tsx:65` — `InstallWithAI`, the choice and the path; `:31` — `Commands`, the whole text and the copy (R6); `:106` — `Paths`, the list (R5)
- `apps/web/src/features/app/InstallWithAI.module.css` — the command box that wraps (R6)
- `apps/web/src/lib/i18n/texts/install-with-ai.ts` — the texts, in Portuguese and English
- `apps/web/src/features/drawer/ItemDrawer.tsx:251` — the box in the "Instalar" tab, with the item's one-click links as the manager row
- `apps/web/src/features/packs/PackPage.tsx:78` — the box on the pack page; `apps/web/src/features/packs/PackCard.tsx:62` — `PackOneClick`, the pack's one-click links
- `apps/web/src/features/setup/InstallPanel.tsx:90` — the box in My setup, with the manager card

## Tests

- `packages/core/test/web-install.test.ts` — R1: only the five values; R3: `gerenciador` only with an agent and first; R4: one sample item per row, `cursor` and `vscode` with no path; R5: the list order with the items with no path apart; R2: no `node:` and no `core/node` import
- `apps/web/test/install-with-ai.test.tsx` — R1: an invalid saved value becomes `''`; R3, R4: asks with `ia` empty, `gerenciador` only with a published agent and first, a saved `gerenciador` without an agent asks again, the choice saved and read again after reloading, "Trocar IA"; R4, R6: the whole command text before the copy button with the seal, no truncation in the CSS, "Já vem no Claude", "Sem caminho nesta IA"; R5: the list order; pack page: the one-click links only with `gerenciador`
- `apps/web/test/pack-page.test.tsx` and `apps/web/test/one-click.test.tsx` — the pack's one-click links with `ia` `gerenciador`
- No test: the box in the drawer and in My setup (only on the pack page and on its own).

## Known failures

- With `ia` empty, the drawer, the pack page and My setup no longer show the one-click links until the user picks `gerenciador`: one more click than before for whoever already uses the manager.
