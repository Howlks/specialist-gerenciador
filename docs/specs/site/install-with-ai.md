# Install with your AI

> Status: ready · Area: site, core and operations

## What it does

The item drawer, the item page, the pack page and My setup have an "Instalar na sua IA" ("Install in your AI") box.
It asks once which AI the user has and then shows the path that AI accepts, item by item: the manager's "Instalar" button, the generated marketplace, the item's own commands, the terminal command for another AI, the Cursor or VS Code link or the address of a connector, the skill `.zip` files for the Claude chat, "Já vem no Claude" ("Already in Claude"), or "Sem caminho nesta IA" ("No path in this AI") with today's path.
The site only shows the path: nothing changes on the computer through it.
The repository is also a Claude Code marketplace generated from the public catalog: the house plugin and the offerable catalog plugins, each pinned to the analyzed commit.

## Rules

R1. The AI lives in the `ia` field of `specialist-agent-v1` ([local-state.md](local-state.md) R1): one of `WEB_AIS`: `gerenciador`, `claude` (Claude Code), `claude-web` (the Claude chat), `chatgpt`, every other AI of `INSTALL_AIS` and `vscode`, with the names of the core's list ([filters-and-search.md](../core/filters-and-search.md) R23). On read, anything else becomes `''`. The choice stays after reloading the page.
R2. The AI list, the table of R4, the list rule of R5, the offer of R8, the generator of R9 and the index reader of R16 live in `packages/core/src/web-install.ts`, with no `node:*` and no `core/node/*` import, so the site, `scripts/data.mjs` and later the hosted connector use the same functions.
R3. `gerenciador` is in the list only with a published agent (a valid `app.agent.url`, [one-click.md](one-click.md) R1), and then it is the first one. A saved `gerenciador` without a published agent counts as `''`, so the box asks again. With `gerenciador`, the box shows the screen's own one-click links ([one-click.md](one-click.md) R12, R15, R16): "Instalar com um clique" ("Install in one click") and "Remover" ("Remove") in the drawer and on the item page, the pack's links on the pack page, the manager card in My setup. With any other AI there is no `specialist-agent://` button in the box.
R4. With `ia` empty the box asks "Qual IA você usa?" ("Which AI do you use?") with one button per AI of R3 and shows no path. With `ia` set it shows the AI's name after "Caminho para:" ("Path for:"), the path, and "Trocar IA" ("Change AI"), which empties `ia` and asks again. The first row of the table that matches the AI and the item applies:

| `ia` | Item | Path |
| --- | --- | --- |
| `gerenciador` | any item | the one-click links of R3 |
| `claude` | offerable (R8) with `plugin` (R7), with `app.marketplaceOpen` (R11) | `claude plugin marketplace add Howlks/specialist-gerenciador`, then `claude plugin install <plugin.name>@specialist-agent` |
| `claude` | `kind` `plugin`, `mod`, `skill` or `mcp`, with `ccpc` in `env`, `i.t` `cmd` and at least one command in `i.c` | the commands of `i.c`, in order |
| `claude-web` | `chat` equal to `builtin` | "Já vem no Claude" |
| `cursor`, `vscode` | offerable (R8) with `mcp` (R12) | the item's link (R13) |
| `claude-web` | offerable (R8) with `chat` in `env` and a `.zip` in the index (R16) | each `.zip`, then the upload steps: Customize > Skills, upload |
| `claude-web`, `chatgpt` | offerable (R8) connector with an https address, in `mcp` or its own `claude mcp add` | the address (R17) |
| any other AI | a `skill` or `mcp` with a recipe for it (`recipeAis`) | `npx specialist-agent install <id> --ai <ia>` |
| any | the rest | "Sem caminho nesta IA" and today's path (the manager or the install script) |

An item curation blocked (`security.reviewed.blocked`) has no path in the box, whatever the AI. Under an AI other than Claude Code, when every item with no path is a skill, plugin, mod or connector, the box says it only installs in Claude Code. The drawer's script (Claude Code commands) hides for those kinds, and the scripts of My setup say they install in Claude Code.
R5. In a pack and in My setup the box applies the table item by item, in the list order (the pack's items; the My setup items still to install). The `marketplace add` shows once, at the top, when some item takes that row. The items with a path come first, each with its name; the items with no path go together at the end, under one "Sem caminho nesta IA". My setup with nothing to install shows the manager card with no box.
R6. A command path (the `marketplace add`, the install line and `i.c`) shows the whole text before the copy button: every command, one per line, with no `…` and no CSS truncation (the box wraps the text). A `.zip` path shows each whole file name the same way, before its download button. The item's `SecuritySeal` sits next to the path, for commands, `.zip` files and "Já vem no Claude".
R7. Optional item field `plugin`, `{ name, folder }`: `name` from the plugin's `.claude-plugin/plugin.json`, `folder` the plugin root relative to the `repo` root (`''` is the root). `scripts/validate.mjs` and `validateCatalog` use the core rule (`pluginProblems`): no other key, `name` in `^[a-z0-9][a-z0-9-]*$`, not `specialist-agent` and not repeated in the catalog, `folder` empty or segments joined by `/`, with no `.`, `..`, `\` or leading `/`. Curation fills it only when the item's own `i.c` and the repository at `security.commit` confirm both.
R8. Offerable is the item with a 40-hex `security.commit`, an effective level other than `risk` (`security.reviewed.level` over `security.level`), not blocked by curation and with `isAdvancedItem(item, packs)` false: an advanced-use item asks for the acceptance of `operations/catalog-security.md` R14 and stays in the manager. Level `warning` stays offerable, with the seal in the R9 `description` and next to the path (R6).
R9. `scripts/data.mjs` writes `.claude-plugin/marketplace.json` from the public catalog, with no network: the top and the house plugin of `core/plugin-and-marketplace.md` R1 and R11; then, in `id` order, one entry per offerable item with `plugin`: `name` `plugin.name`, `description` `sub` (plus ` [Selo: atenção]` at `warning`), `source` `{ source: "github", repo, sha: security.commit }` when `folder` is `''`, else `{ source: "git-subdir", url: "https://github.com/<repo>.git", path: folder, sha: security.commit }`.
R10. The `validar` job of `.github/workflows/validar.yml` runs `claude plugin validate .claude-plugin/marketplace.json` through `npx`, with `@anthropic-ai/claude-code` at an exact version published at least 7 days before (`2.1.337`), and a temporary `HOME`: it needs no sign-in. An error fails the job; a sample with a 12-hex `sha` that passes fails it too.
R11. `app.marketplaceOpen` in `data/config.json` (only `true` counts) turns on the marketplace row of R4. Off, the item falls to the next row; `marketplace.json` is generated and validated the same way. It is on: the repository is public, which `marketplace add` needs.
R12. Optional field `mcp` of an `mcp` item: `{ command, args }` or `{ url }`, no other key. Older apps refuse a new key, so a switch is on the item's `claude mcp add --env NAME=0` line and `catalogServer` joins the two. Values: `0`, `1`, `true`, `false`, `on`, `off`; others give no link and no recipe. `command` is a program name (no path, no space), `args` a list of non-empty texts, `url` `https` with no user or password. A package that `npx`, `bunx`, `pnpm dlx` or `uvx` downloads needs an exact version (`name@1.2.3`): `@latest` or none is refused, as in `planned/security-phase-2.md` R4. `scripts/validate.mjs` and `validateCatalog` use the core rule (`mcpProblems`); the manager's Cursor and Codex recipe reads the field with the same rule (`readMcpField`). Curation fills it only when the item's own `i.c` and the repository's README at `security.commit` confirm the command or address.
R13. The link: Cursor `cursor://anysphere.cursor-deeplink/mcp/install?name=<id>&config=<base64 of the JSON of mcp and its switches>`, VS Code `vscode:mcp/install?<JSON with name equal to the id and the same keys>`, each value URL-encoded. The row shows, in order: what the AI will run (the switches, `command` and `args`) or reach (`url`), the whole link text with the copy button (R6), then "Abrir no Cursor" or "Abrir no VS Code" ("Open in …"), with the item's `SecuritySeal` next to it.
R14. Optional field `skills` of a `skill` or `plugin` item: the repository folders that hold a `SKILL.md`, relative to the root. `scripts/validate.mjs` and `validateCatalog` use the core rule (`skillsProblems`): a non-empty list; no empty path, `.` or `..` segment, `\` or leading `/`; no path repeated and no two with the same last segment. Curation fills it only for folders that exist at `security.commit` and that the item's own install takes.
R15. The step "Gerar os .zip de skill" of `.github/workflows/publicar-site.yml`, after the build and before publishing, runs `scripts/zip-skills.mjs`. For each `skills` folder of an offerable item with `gh.license` in `ZIP_LICENSES` (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `CC-BY-4.0`) and a `LICENSE*`, `LICENCE*` or `COPYING*` file at the root, it fetches `security.commit` (depth 1, only the blobs it needs) and writes `apps/web/out/skills/<id>/<last segment>-<first 12 hex>.zip`: the folder at the root, without what `manager/on-the-web.md` R3 leaves out, plus `LICENSE-source` (the root license file) and `AUTHORS-source.txt` (repository, commit, folder, license). No `.zip` for a folder without `SKILL.md`, with a file `scanFile` does not read (`scanReads`) or above 307,200 bytes, over 31,457,280 bytes in all (`manager/on-the-web.md` R4) or with a `scanFile` finding above `info`. A repository that does not download only loses its `.zip`, with a warning; the step fails only when it cannot write its own files.
R16. The step always writes `apps/web/out/skills/index.json`, `{ version: 1, skills: [{ id, skill, file, bytes, license }] }`. The box reads it at runtime, only with `claude-web`, once per page; `readSkillIndex` keeps an entry only with `file` `skills/<id>/<skill>-<12 hex>.zip` and a license of the list. Without the index, no item has a `.zip`.
R17. The address row shows the whole address with the copy button and says to add it as a custom connector in the settings of that chat, which some plans do not have.

## Files

- `packages/core/src/web-install.ts:13` — `WEB_AIS`; `:19` — `readAI` (R1); `:24` — `aiChoices`; `:29` — `effectiveAI` (R3); `:60` — `isOfferable` (R8); `:143` — `cursorLink`, `:147` — `vscodeLink` (R13); `:167` — `webPath` (R4); `:200` — `webPlan` (R5); `:247` — `buildMarketplace` (R9)
- `packages/core/src/catalog.ts:102` — `pluginProblem`, `:113` — `pluginProblems` (R7); `scripts/validate.mjs:300` — the same rule
- `packages/core/src/catalog.ts:136` — `mcpProblem`, `:156` — `readMcpField`, `:163` — `mcpProblems` (R12); `scripts/validate.mjs:302` — the same rule; `packages/core/src/ai-recipe.ts:140` — the manager's recipe reads it
- `packages/core/src/catalog.ts:198` — `skillsProblems` (R14); `scripts/validate.mjs:304`
- `packages/core/src/web-install.ts:123` — `readSkillIndex` (R16)
- `scripts/zip-skills.mjs:168` — `zipSkills` (R15); `scripts/security-rules.mjs:532` — `scanReads`; `.github/workflows/publicar-site.yml:66`
- `apps/web/src/features/app/skill-index.ts:27` — `useSkillIndex` (R16); `apps/web/scripts/post-build.mjs:83` — checks a `skills/` in `out/`
- `scripts/data.mjs:293` — the marketplace text; `:399` — writes it (R9)
- `data/config.json` and `apps/web/src/lib/config.ts:98` — `app.marketplaceOpen` (R11)
- `apps/web/src/lib/state.ts:113` — `ia` in `clearState` (R1)
- `apps/web/src/features/app/InstallWithAI.tsx:135` — `InstallWithAI`; `:37` — `Commands` (R6); `:65` — `LinkPath` (R13); `:89` — `ZipPath` (R6); `:180` — `Paths` (R5)
- `apps/web/src/features/app/InstallWithAI.module.css` — the box that wraps (R6)
- `data/catalog.json` — the `mcp` of the connectors (R12) and the `skills` of the skill items (R14)
- `apps/web/src/lib/i18n/texts/install-with-ai.ts` — the texts, in Portuguese and English
- `apps/web/src/features/drawer/ItemDrawer.tsx:251` — the box in the "Instalar" tab, the one-click links as the manager row
- `apps/web/src/features/packs/PackPage.tsx:78` — the box on the pack page; `apps/web/src/features/packs/PackCard.tsx:62` — `PackOneClick`, the pack's one-click links
- `apps/web/src/features/setup/InstallPanel.tsx:90` — the box in My setup, with the manager card
- `.github/workflows/validar.yml:27` — the `claude plugin validate` step (R10)

## Tests

- `packages/core/test/web-install.test.ts` — R1: only the values of the list; R3: `gerenciador` only with an agent and first; R4: one sample item per row, the marketplace row before `i.c`, off or out of the offer falls through, the `.zip`, address and terminal rows; R12: the field rule, `@latest` or no version refused, only on `mcp` items; R13: both links decoded back; R5: the list order, one `marketplace add`; R7, R14: the field rules; R8: the offer, a `risk` review over an `ok` seal, a block, an item only in advanced packs; R9: house first, `id` order, both sources, the seal, the same text twice; R16: the index reader; R2: no `node:` or `core/node` import
- `packages/cli/test/marketplace.test.ts` — R9: the file equals the generated one, house first, every other entry pinned to the item's 40-hex commit, every offerable item with `plugin` and no other
- `apps/web/test/install-with-ai.test.tsx` — R1: an invalid value becomes `''`; R3, R4: asks with `ia` empty, `gerenciador` only with an agent and first, a saved `gerenciador` without one asks again, the choice kept after reloading, "Trocar IA"; R4, R6: the whole command before the copy button with the seal, no CSS truncation, "Já vem no Claude", "Sem caminho nesta IA"; R5: the list order; R11: only `true`, the `marketplace add` once on top, off falls to `i.c`; R13: the `command` and `args` or the `url`, the whole link with copy, the open button, the seal; R6, R16: no `.zip` without the index or with another AI, each whole name before its button, the seal, the steps once; pack page: the one-click links only with `gerenciador`
- `tests/test-zip-skills.mjs` — R15, R16 on local repositories: the analyzed commit (not a later one), 12 hex, folder at the root, exclusions, both extra files, the same bytes twice; no `.zip` for each R15 case and a license out of the list; a repository that does not download; `index.json`
- `tests/test-workflows.mjs` — R15: the step's place, with no secret
- R10 is proven in the CI step, with the short-`sha` sample.
- No test: the box in My setup; a real `marketplace add` and install in Claude Code; a real link opened in Cursor or VS Code; a real `.zip` uploaded to Claude.

## Known failures

- `plugin` is in `frontend-design`, `chrome-devtools`, `unity` and `expo`. `unreal` is out: `claude plugin validate` warns its name reads as Anthropic's (suspected: a third-party marketplace may refuse it).
- Not confirmed: whether Cursor and VS Code accept the link with only `command` and `args`, or `url` (VS Code's config also writes `type`), and whether Cursor on Windows starts `npx` without `cmd /c` (`windowsLaunch` adds it).
- Without `mcp`: `task-master` (needs API keys in `env`), the plugin connectors (`chrome-devtools`, `magic-21st`, `ida-mcp`), the `info` ones (`context7`, `unity-mcp`, `godot-ai`, `x64dbg-mcp`), `audio-studio` (`repo`) and those out of the offer (`ghidra-mcp`, `radare2-mcp`, `jadx-ai-mcp`, `burp-mcp`, `remnux-mcp`).
- R15 skips a folder with a file the scan does not read (images, data, `.yaml`, `.txt`), so nothing goes out unread with the seal: no `.zip` for `threejs-game` (`agents/openai.yaml`) or 5 of 7 `ui-ux-pro-max` folders.
- The `.zip` root is the last segment, not the `SKILL.md` `name` of `manager/on-the-web.md` R3. Not confirmed: which Claude accounts show the upload. `npm run publish-site` sends no `.zip` unless `scripts/zip-skills.mjs` runs first.
