# Install from the web

> Status: planned · Area: site, operations and core

## What it does

It lets the user put skills, plugins and connectors into their AI from the site, without the manager. The site asks for the AI once and shows the path that AI accepts: command, link or `.zip`. The marketplace and the `.zip` files come out pinned to the analyzed commit.
The manager is one of the AIs in the list and stays the complete path (update, disable, roll back, measure context).
The hosted MCP connector has its own spec: `planned/hosted-connector.md`.

## Rules

**The generated marketplace**

R1. `scripts/data.mjs` also writes `.claude-plugin/marketplace.json`, generated only from the public catalog (the same as `catalog/catalog.json`), with no network: the top and the house plugin as in `core/plugin-and-marketplace.md` R1 and R11; then, in `id` order, one entry per offerable item (R15) that has `plugin` (R12), with `name` equal to `plugin.nome`, `description` equal to `sub` (with a space and `[Selo: atenção]` at the end when the effective level is `atencao`) and `source` `{ source: "github", repo: <repo>, sha: <seg.commit> }` when `plugin.pasta` is `''`, or `{ source: "git-subdir", url: <repo>, path: <plugin.pasta>, sha: <seg.commit> }`. The same catalog gives the same file, byte for byte.
R3. The `validar` job of `.github/workflows/validar.yml` runs `claude plugin validate` on `.claude-plugin/marketplace.json`, with `@anthropic-ai/claude-code` through `npx`, at an exact version published at least 7 days ago. A validation error fails the job. The same step validates a sample marketplace with a 12-hex `sha` and fails the job if it passes: the pinned version must know `sha`.

**One path per AI**

R4. The AI lives in the new `ia` field of `specialist-agent-v1`: `gerenciador`, `claude` (Claude Code, the same id as the controller's), `claude-web` (the Claude chat), `cursor` or `vscode`; any other value becomes `''` when read. With `ia` empty, the site asks for the AI before showing the path; with `ia` filled in, it shows the path directly, with "Trocar IA", and the choice stays after reloading the page. The first row of the table that matches the AI and the item applies. In a pack and in My setup it applies item by item, with the `marketplace add` only once, at the top, and the items with no path together at the end. The site reads the `.zip` index at `/skills/index.json` (R6); without the index, no item has a `.zip`.

| `ia` | Item | Path |
| --- | --- | --- |
| `gerenciador` | any item, pack and My setup | the "Instalar" ("Install") button of `site/one-click.md` (R16) |
| `claude` | offerable (R15) with `plugin` (R12), with `app.marketplaceAberto` (R17) | `claude plugin marketplace add Howlks/specialist-gerenciador` and one `claude plugin install <plugin.nome>@specialist-agent` |
| `claude` | `plugin`, `mod`, `skill` or `mcp` with `ccpc` in `env` and `i.t` `cmd` | the commands of `i.c`, in order |
| `claude-web` | `chat` equal to `builtin`; or `chat` in `env` and a `.zip` in the index (R6) | "Já vem no Claude"; or the link of each `.zip` and the upload steps |
| `cursor`, `vscode` | offerable (R15) with the `mcp` field (R14) | `cursor://anysphere.cursor-deeplink/mcp/install?name=<id>&config=<JSON of the mcp field in base64>`; `vscode:mcp/install?<JSON with name equal to the id and the mcp field, URL-encoded>` |
| any | the rest, and every `app`, `lib` and `cli` | "Sem caminho nesta IA" and today's path (manager or scripts) |

R5. Every path shows the whole text before the copy, open or download button: the command, the address or the file name, with no `…` and no CSS truncation. The item's `SecuritySeal` sits next to it. In the Cursor and VS Code link, the `command` and the `args`, or the `url`, also show. The site only shows the path; the user is the one who opens, copies or uploads, and nothing changes on their computer through the site.
R6. The new step "Gerar os .zip de skill" of `.github/workflows/publicar-site.yml`, after `npm run build` and before publishing, runs `scripts/zip-skills.mjs`. For each `skills` folder (R13) of an offerable item (R15) with `gh.licenca` in `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause` or `CC-BY-4.0` and a license file (`LICENSE*`, `LICENCE*` or `COPYING*`) at the repository root, it fetches the commit (`git fetch --depth 1 origin <seg.commit>`) and writes `apps/web/out/skills/<id>/<last segment of the folder>-<first 12 hex>.zip`, with the folder at the root of the `.zip`, without what `manager/on-the-web.md` R3 removes, and with two extra files inside the folder: `LICENSE-origem` (the root license file) and `AUTORIA-origem.txt` (the repository address, the commit and the license). Each file goes through `scanFile` (`scripts/security-rules.mjs:211`). No `.zip` for a folder that does not download, of an item without a license from the list or without the license file, that has a file above 307,200 bytes (the scan read limit), that adds up to more than 31,457,280 bytes (the limit of `manager/on-the-web.md` R4) or that has a finding above `info`. The step writes `apps/web/out/skills/index.json` (`id`, `skill`, `arquivo`, `bytes`, `licenca`) and stops the publishing if it cannot.

**New data and core**

R12. New optional item field: `plugin`, with `nome` (the `name` from the plugin's `.claude-plugin/plugin.json`) and `pasta` (the plugin root, where `.claude-plugin/` is, relative to the `repo` root; `''` is the root itself). `scripts/validate.mjs` and `validateCatalog` refuse a `nome` outside `^[a-z0-9][a-z0-9-]*$`, equal to `specialist-agent` or repeated in the catalog, and a `pasta` with `..`, with `\` or starting with `/`.
R13. New optional field for `skill` or `plugin` items: `skills`, the list of repository folders that have a `SKILL.md`, relative to the root. Validation refuses an empty path, one with `..`, with `\`, starting with `/`, repeated in the item or with the same last segment as another path of the item.
R14. New optional field for `mcp` items: `mcp`, with `{ command, args }` or `{ url }` (`https` only) and no other key, so that an environment variable value never goes into the link. With `command` `npx`, `uvx` or `bunx`, the package in `args` needs an exact version (`nome@1.2.3`); `@latest` or no version is refused, as in `planned/security-phase-2.md` R4.
R15. Offerable is the item with a 40-hex `seg.commit`, an effective level other than `risco` (`seg.revisado.nivel` overrides `seg.nivel`, like `effectiveLevel` in `scripts/public-catalog.mjs:32`) and `isAdvancedItem(item, packs)` false (`packages/core/src/catalog.ts:334`): an advanced-use item, which asks for the acceptance of `operations/catalog-security.md` R14, does not go out through the web and stays only in the manager. Level `atencao` stays offerable, with the seal written in the R1 `description` and visible next to the path (R5). The offer rule, the R1 generator and the R4 table live in `packages/core`, without importing `node:*` or `core/node/*`. The site, `scripts/data.mjs` and the hosted connector use the same functions.

**Manager and enabling**

R16. `gerenciador` is an `ia` value only with a valid `app.agente.url` (`site/one-click.md` R1); without a published agent it does not show in the list and an `ia` `gerenciador` read from state becomes `''`. With an agent, it is the first in the list. Once chosen, the "Instalar" button of an item, pack and My setup opens the `specialist-agent://` link as today (`site/one-click.md` R2 to R5, "Não abriu?" of R7), and the manager confirms in the window (or, with no window open, in the terminal). "Remover" ("Remove") stays as in `site/one-click.md` R5 and only shows with `gerenciador`. In the other AIs there is no `specialist-agent://` button: the path is the one in the table. `site/one-click.md` R1, R2 and R12 change together.
R17. `app.marketplaceAberto` in `data/config.json` (only `true` counts; empty, missing or any other value is `false`) turns on the first `claude` row of the R4 table. Off, an item with `plugin` falls to the next row or to "Sem caminho nesta IA", and `marketplace.json` (R1) is generated and validated the same way. It is turned on when the repository is public, because `marketplace add Howlks/specialist-gerenciador` only works with it public.

## Files

- `scripts/data.mjs:108` — also writes `.claude-plugin/marketplace.json` (R1)
- `data/catalogo.json`, `packages/core/src/types.ts:59`, `packages/core/src/catalog.ts:67` and `scripts/validate.mjs:205` — fields `plugin`, `skills` and `mcp` and their validation
- `data/config.json:51` and `apps/web/src/lib/config.ts:67` — `app.marketplaceAberto` (R17)
- new: `packages/core/src/web-install.ts` — offer, marketplace and path per AI
- `apps/web/src/lib/state.ts:89` — the `ia` field; new: `apps/web/src/features/app/InstallWithAI.tsx` — AI choice and path; `apps/web/src/features/app/AppLinks.tsx:35` — the `gerenciador` button (R16)
- `.github/workflows/validar.yml:25` — `claude plugin validate` step
- `.github/workflows/publicar-site.yml:50` and new: `scripts/zip-skills.mjs` — skill `.zip` and index

## Tests

- `packages/cli/test/marketplace.test.ts` (changes) — R1: file equal to the one generated from the versioned catalog, house plugin first, every other entry with source `github` or `git-subdir` and a 40-hex `sha`, no item outside the offer, of advanced use or without `plugin`, `atencao` with the seal in the `description`, same output in two runs. R3 is proven in the CI step, with the short-`sha` sample.
- `packages/core/test/web-install.test.ts` (new) — R4 and R12 to R15: one sample item per table row, pack and My setup with a single `marketplace add`, a `risco` review over an `ok` seal and an advanced-use item with an `ok` seal out of the offer, the validation of the three fields and no `node:` in the new core files.
- `apps/web/test/install-with-ai.test.tsx` (new) — R4, R5, R16 and R17: asks with `ia` empty, writes `ia` and reads it again after reloading the state, an invalid value becomes `''`, `gerenciador` only with a published agent and first in the list, `marketplaceAberto` off without the marketplace row, without `/skills/index.json` no `.zip`, whole text and `SecuritySeal` next to it.
- `tests/test-zip-skills.mjs` (new, found by the `npm test` pattern) — R6 on a local git repository with a commit after the analyzed one: the `.zip` comes from the analyzed one, name with 12 hex, folder at the root, exclusions, `LICENSE-origem` and `AUTORIA-origem.txt`, an item without a license from the list or without a license file has no `.zip`, an item with two folders, a file above the limit, an `atencao` finding and `index.json`.

## Known failures

- `.claude-plugin/marketplace.json:10-21` is written by hand, with a single plugin, and `packages/cli/test/marketplace.test.ts:18-23` requires `source` in `./plugins/`, a local folder and an MIT license on every plugin. R1 breaks that test; `core/plugin-and-marketplace.md` R1 and `operations/data-pipeline.md` R2 (output only in `catalog/`) and R6 (the `.zip` carries third-party files, from a repository with a license from the list) change together.
- `seg.commit` has the full commit, in 40 lowercase hex, only once a commit is released (`operations/catalog-security.md` R13, R20), and the `sha` of a Claude Code plugin source only accepts the full commit: nothing is offerable before the first released commit. Order: phase 2 R1, this spec, then the plugin part of phase 2 R2; `operations/catalog-security.md` R13 changes together. Claude Code version 2.1.29 has neither `sha` nor `git-subdir`: the `github` source only has `repo` and `ref`, and the `ref` goes to `git clone --branch`, which does not accept a commit (suspected: there the `sha` is discarded with no error and the plugin comes from the default branch). 2.1.325 has both.
- The plugin name, the source marketplace and the skill folders only exist in the text of `i.c`: `antislop` installs `antislopui@antislopui` (`data/catalogo.json:645`), `ida-mcp` comes from another repository (`data/catalogo.json:6489`) and `phaser` uses `--skill '*'` in the engine repository (`data/catalogo.json:6235`). `anthropic-skills` installs two plugins (`data/catalogo.json:265`) and stays out, because `plugin` is a single one. `core/catalog-format.md` R4 changes with R12 to R14. Suspected: whoever already has `claude-mem@thedotmack` (`data/catalogo.json:2460`) and installs through the generated marketplace ends up with two, the other being `claude-mem@specialist-agent`.
- Connector only as text: `comfyui-mcp` runs `npx -y comfyui-mcp@latest` (`data/catalogo.json:597`), and `context7` (`data/catalogo.json:2569`), `unity-mcp`, `godot-ai` and `x64dbg-mcp` are `info`. Without the `mcp` field (R14), there is no Cursor or VS Code link.
- On the site, "Instalar" opens `specialist-agent://` (`apps/web/src/features/app/AppLinks.tsx:35`) and only shows with the agent published (`apps/web/src/features/drawer/ItemDrawer.tsx:170`); `clearState` does not know `ia` (`apps/web/src/lib/state.ts:89-102`); the export checks a closed list, without `skills/` (`apps/web/scripts/post-build.mjs:32`). `site/one-click.md` R1, R2 and R12 (R16), `site/local-state.md` R1 and `site/routes-and-static-export.md` R3 and R9 change.
- `scanFile` only reads instructions, code and configuration (`scripts/security-rules.mjs:152-154`, `:180`): images, binaries, `.tsx`, `.html`, code in `tests/` or `examples/` and the other `.md` files outside `skills/`, `agents/`, `commands/` and `.claude/` would go into the R6 `.zip` unread, with the "analisado" ("analyzed") seal.
- To confirm before building: whether `claude plugin validate` runs without sign-in; in which Claude accounts skill upload as `.zip` shows up; whether Cursor and VS Code accept the link with only `command` and `args`, or `url`.
- Outside this spec: the hosted MCP connector, the counter and the hosting, in `planned/hosted-connector.md`.
- Outside this spec: a marketplace per theme (`https://<site>/marketplaces/<tema>.json`), postponed: the same plugin in two marketplaces becomes two ids, and a marketplace added by URL does not accept a relative source. No owner spec yet.
- Outside this spec: Codex, Gemini CLI, OpenCode, Windsurf and ChatGPT as `ia` values, after confirming each one's command, in `planned/manage-cursor-and-codex.md` (Codex) and `core/more-ais-and-manifest.md` (the others); and the path Customize > Plugins > Add marketplace in the Claude chat and desktop, which an account without that menu does not have.
- Outside this spec: the vocabulary of AI names (`claude` is Claude Code, `claude-web`, `cursor`, `codex`, `vscode`, `gemini-cli`, `opencode`, `windsurf`) is documented in `core/controller-adapters.md`; this spec uses only `gerenciador`, `claude`, `claude-web`, `cursor` and `vscode`.
